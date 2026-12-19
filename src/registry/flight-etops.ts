/**
 * ETOPS helpers: how far a twin-engine aircraft may stray from a diversion
 * airport, and where a route leaves that area.
 *
 * Distances are great-circle distances on a spherical Earth (R = 6371 km),
 * flown in still air at the one-engine-inoperative cruise speed, which is how
 * the ETOPS area of operation is defined. Real dispatch also accounts for
 * wind, fuel and alternate weather minima: treat the result as a visual
 * approximation, not flight planning.
 *
 * Pure functions with no dependencies, so they run on the server, in a worker
 * or in tests as well as in the browser.
 */

type Coordinates = [number, number];

/** Common ETOPS approval levels, in minutes of one-engine flying time. */
export const ETOPS_LEVELS = [60, 120, 180, 330] as const;

/** One-engine-inoperative cruise speed used when none is given, in knots. */
export const ETOPS_DEFAULT_SPEED_KNOTS = 420;

const EARTH_RADIUS_KM = 6371;
const KM_PER_NAUTICAL_MILE = 1.852;

/** A diversion airport: an IATA code, a [longitude, latitude] pair, or a named point. */
export type EtopsAlternateInput =
  | string
  | Coordinates
  | { name: string; coordinates: Coordinates };

/** An alternate with its position resolved. */
export type EtopsAlternate = {
  /** IATA code, the given name, or "lat°, lng°" for bare coordinates */
  name: string;
  /** [longitude, latitude] */
  coordinates: Coordinates;
};

/** Distance in km covered in `minutes` at `speedKnots`. */
export function getEtopsRadiusKm(
  minutes: number,
  speedKnots: number = ETOPS_DEFAULT_SPEED_KNOTS,
): number {
  return (Math.max(0, minutes) / 60) * speedKnots * KM_PER_NAUTICAL_MILE;
}

/** Minutes needed to fly `distanceKm` at `speedKnots` in still air. */
export function getDiversionMinutes(
  distanceKm: number,
  speedKnots: number = ETOPS_DEFAULT_SPEED_KNOTS,
): number {
  if (speedKnots <= 0) return Number.POSITIVE_INFINITY;
  return (distanceKm / (speedKnots * KM_PER_NAUTICAL_MILE)) * 60;
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/** Great-circle distance in km between two [longitude, latitude] points. */
export function greatCircleDistanceKm(a: Coordinates, b: Coordinates): number {
  const lat1 = toRadians(a[1]);
  const lat2 = toRadians(b[1]);
  const dLat = lat2 - lat1;
  const dLng = toRadians(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * `count` evenly spaced points on the great circle from `from` to `to`,
 * endpoints included. Longitudes are unwrapped so consecutive points never
 * jump by more than 180°; values may fall outside ±180°.
 */
export function sampleGreatCircle(
  from: Coordinates,
  to: Coordinates,
  count: number,
): Coordinates[] {
  const n = Math.max(2, Math.round(count));
  const start = toVector(from);
  const end = toVector(to);
  const angle = greatCircleDistanceKm(from, to) / EARTH_RADIUS_KM;
  // Unit vector perpendicular to `start` in the plane of the great circle,
  // pointing towards `end`. For (near-)antipodal endpoints every great
  // circle through both is equally short, so pick a stable one through the
  // poles (or through the 90° meridian when starting at a pole).
  let toward = subtract(end, scale(start, dot(start, end)));
  if (length(toward) < 1e-9) {
    const reference: Vector =
      Math.abs(start[2]) > 0.999 ? [0, 1, 0] : [0, 0, 1];
    toward = subtract(reference, scale(start, dot(start, reference)));
  }
  toward = scale(toward, 1 / length(toward));
  const points: Coordinates[] = [];

  for (let index = 0; index < n; index += 1) {
    const step = (index / (n - 1)) * angle;
    const point: Coordinates =
      angle < 1e-9
        ? [from[0], from[1]]
        : toCoordinates([
            start[0] * Math.cos(step) + toward[0] * Math.sin(step),
            start[1] * Math.cos(step) + toward[1] * Math.sin(step),
            start[2] * Math.cos(step) + toward[2] * Math.sin(step),
          ]);
    if (index === n - 1 && angle >= 1e-9) point[1] = to[1];
    const previous = points[points.length - 1];
    if (previous) {
      while (point[0] - previous[0] > 180) point[0] -= 360;
      while (point[0] - previous[0] < -180) point[0] += 360;
    }
    points.push(point);
  }
  return points;
}

type Vector = [number, number, number];

function toVector([longitude, latitude]: Coordinates): Vector {
  const lat = toRadians(latitude);
  const lng = toRadians(longitude);
  return [
    Math.cos(lat) * Math.cos(lng),
    Math.cos(lat) * Math.sin(lng),
    Math.sin(lat),
  ];
}

function toCoordinates([x, y, z]: Vector): Coordinates {
  return [
    toDegrees(Math.atan2(y, x)),
    toDegrees(Math.atan2(z, Math.sqrt(x * x + y * y))),
  ];
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a: Vector, k: number): Vector => [a[0] * k, a[1] * k, a[2] * k];
const subtract = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const length = (a: Vector) => Math.sqrt(dot(a, a));

/**
 * Identity of an alternate: its name and position, so two alternates that
 * share a display name but sit in different places stay distinct.
 */
export function getEtopsAlternateKey(alternate: EtopsAlternate): string {
  return `${alternate.name}@${alternate.coordinates[0]},${alternate.coordinates[1]}`;
}

/** One point along the route with its nearest diversion airport. */
export type EtopsRouteSample = {
  /** [longitude, latitude]; longitude may be unwrapped beyond ±180° */
  coordinates: Coordinates;
  /** Fraction of the route flown, 0 to 1 */
  progress: number;
  /** Distance flown from the origin, in km */
  distanceFromOriginKm: number;
  /** The closest alternate, or null when no alternates were given */
  nearest: EtopsAlternate | null;
  /** Great-circle distance to the nearest alternate, in km */
  diversionKm: number;
  /** One-engine flying time to the nearest alternate, in minutes */
  diversionMinutes: number;
  /** True when the nearest alternate is within the ETOPS limit */
  withinLimit: boolean;
};

/** A continuous stretch of the route beyond the ETOPS limit. */
export type EtopsExceedance = {
  startProgress: number;
  endProgress: number;
  /** Length of the stretch, in km */
  lengthKm: number;
  /** Longest diversion time inside the stretch, in minutes */
  maxDiversionMinutes: number;
};

export type EtopsRouteAnalysis = {
  etopsMinutes: number;
  speedKnots: number;
  /** Radius of each alternate's circle, in km */
  radiusKm: number;
  /** Total great-circle length of the route, in km */
  routeDistanceKm: number;
  samples: EtopsRouteSample[];
  /** Stretches beyond the limit, in route order */
  exceedances: EtopsExceedance[];
  /** The sample farthest (in time) from any alternate */
  worst: EtopsRouteSample | null;
  /** Share of the route length beyond the limit, 0 to 1 */
  outsideShare: number;
  /** True when every sample is within the limit */
  compliant: boolean;
  /** Alternates that are the nearest one somewhere along the route */
  usedAlternates: EtopsAlternate[];
};

export type EtopsRouteOptions = {
  /** ETOPS approval in minutes, e.g. 60, 120, 180 or 330 */
  etopsMinutes: number;
  /** One-engine-inoperative cruise speed in knots (default: 420) */
  speedKnots?: number;
};

/**
 * Walk `path` (ordered [longitude, latitude] points, typically from
 * `sampleGreatCircle`) and find, for every point, the nearest alternate and
 * how long the diversion would take.
 */
export function analyzeEtopsPath(
  path: readonly Coordinates[],
  alternates: readonly EtopsAlternate[],
  { etopsMinutes, speedKnots = ETOPS_DEFAULT_SPEED_KNOTS }: EtopsRouteOptions,
): EtopsRouteAnalysis {
  const radiusKm = getEtopsRadiusKm(etopsMinutes, speedKnots);
  const cumulative: number[] = [0];
  for (let index = 1; index < path.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] +
        greatCircleDistanceKm(path[index - 1], path[index]),
    );
  }
  const routeDistanceKm = cumulative[cumulative.length - 1] ?? 0;
  const used = new Map<string, EtopsAlternate>();

  const samples = path.map((point, index): EtopsRouteSample => {
    let nearest: EtopsAlternate | null = null;
    let diversionKm = Number.POSITIVE_INFINITY;
    for (const alternate of alternates) {
      const distance = greatCircleDistanceKm(point, alternate.coordinates);
      if (distance < diversionKm) {
        diversionKm = distance;
        nearest = alternate;
      }
    }
    if (nearest) used.set(getEtopsAlternateKey(nearest), nearest);
    const diversionMinutes = getDiversionMinutes(diversionKm, speedKnots);
    return {
      coordinates: point,
      progress:
        routeDistanceKm > 0
          ? cumulative[index] / routeDistanceKm
          : path.length > 1
            ? index / (path.length - 1)
            : 0,
      distanceFromOriginKm: cumulative[index],
      nearest,
      diversionKm,
      diversionMinutes,
      withinLimit: diversionMinutes <= etopsMinutes,
    };
  });

  const exceedances: EtopsExceedance[] = [];
  let current: EtopsExceedance | null = null;
  let worst: EtopsRouteSample | null = null;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index];
    if (!worst || sample.diversionMinutes > worst.diversionMinutes) {
      worst = sample;
    }
    if (sample.withinLimit) {
      if (current) {
        // Close the stretch where the limit is crossed between samples.
        current.endProgress = crossingProgress(
          samples[index - 1],
          sample,
          etopsMinutes,
        );
        exceedances.push(current);
        current = null;
      }
      continue;
    }
    if (!current) {
      current = {
        startProgress:
          index === 0
            ? 0
            : crossingProgress(samples[index - 1], sample, etopsMinutes),
        endProgress: 1,
        lengthKm: 0,
        maxDiversionMinutes: sample.diversionMinutes,
      };
    }
    current.maxDiversionMinutes = Math.max(
      current.maxDiversionMinutes,
      sample.diversionMinutes,
    );
  }
  if (current) exceedances.push(current);
  for (const stretch of exceedances) {
    stretch.lengthKm =
      (stretch.endProgress - stretch.startProgress) * routeDistanceKm;
  }

  const outsideShare = exceedances.reduce(
    (total, stretch) => total + stretch.endProgress - stretch.startProgress,
    0,
  );

  return {
    etopsMinutes,
    speedKnots,
    radiusKm,
    routeDistanceKm,
    samples,
    exceedances,
    worst,
    outsideShare,
    compliant: exceedances.length === 0,
    usedAlternates: [...used.values()],
  };
}

/**
 * Where the diversion time crosses `limit` between two consecutive samples,
 * as a fraction `t` of the way from `a` to `b` (linear estimate).
 */
export function getEtopsLimitCrossing(
  a: EtopsRouteSample,
  b: EtopsRouteSample,
  limit: number,
): number {
  const span = b.diversionMinutes - a.diversionMinutes;
  if (!Number.isFinite(span) || span === 0) return 0.5;
  return Math.min(1, Math.max(0, (limit - a.diversionMinutes) / span));
}

function crossingProgress(
  a: EtopsRouteSample,
  b: EtopsRouteSample,
  limit: number,
): number {
  const t = getEtopsLimitCrossing(a, b, limit);
  return a.progress + (b.progress - a.progress) * t;
}

/** Sample the route at `progress` (0 to 1) by nearest sample. */
export function getEtopsSampleAt(
  analysis: EtopsRouteAnalysis,
  progress: number,
): EtopsRouteSample | null {
  const { samples } = analysis;
  if (samples.length === 0) return null;
  const clamped = Math.min(1, Math.max(0, progress));
  let best = samples[0];
  for (const sample of samples) {
    if (
      Math.abs(sample.progress - clamped) < Math.abs(best.progress - clamped)
    ) {
      best = sample;
    }
  }
  return best;
}

/**
 * A spread of airports often used as en-route alternates on oceanic, polar
 * and remote routes, all in flightcn's airport list except the few given as
 * named points. A starting point for demos: pass your own list for anything
 * that matters.
 */
export const ETOPS_ALTERNATES: readonly EtopsAlternateInput[] = [
  // North Pacific and Aleutians
  "ANC",
  { name: "CDB", coordinates: [-162.7254, 55.2056] },
  { name: "SYA", coordinates: [174.1136, 52.7123] },
  "PKC",
  "CTS",
  "NRT",
  "HNL",
  { name: "MDY", coordinates: [-177.3813, 28.2017] },
  "GUM",
  "MAJ",
  "SEA",
  "SFO",
  "YVR",
  "LAX",
  // South Pacific
  "PPT",
  "NAN",
  "APW",
  "TBU",
  "RAR",
  "NOU",
  "AKL",
  "CHC",
  "IPC",
  "SCL",
  "BNE",
  "SYD",
  // North Atlantic and Arctic
  "KEF",
  "SFJ",
  "GOH",
  "YYT",
  "YHZ",
  "BOS",
  { name: "TER", coordinates: [-27.0908, 38.7618] },
  "PDL",
  "LIS",
  "TOS",
  "MMK",
  // South Atlantic and Africa
  "SID",
  "DKR",
  "ACC",
  "GIG",
  "JNB",
  "CPT",
  "NBO",
  // Indian Ocean
  "MRU",
  "SEZ",
  "MLE",
  "CMB",
  "PER",
  "DRW",
  // Asia, Russia and the Middle East
  "TPE",
  "HKG",
  "ICN",
  "VVO",
  "IKT",
  "KJA",
  "OVB",
  "ULN",
  "DME",
  "HEL",
  "DEL",
  "DXB",
  "BKK",
  "SIN",
];
