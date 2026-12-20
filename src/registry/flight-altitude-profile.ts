import type { AirportRef } from "./flight-airports";
import { resolveAirport } from "./flight-airports-utils";
import { greatCircleDistanceKm, sampleGreatCircle } from "./flight-etops";

type Coordinates = [number, number];

export const FEET_PER_METER = 3.28084;
const KM_PER_NM = 1.852;
const EARTH_RADIUS_KM = 6371;
/** Same cruise estimate as the FlightRoute tooltip. */
const CRUISE_SPEED_KMH = 850;
/** Ground speed in climb and descent, as a share of cruise speed. */
const CLIMB_DESCENT_SPEED_FACTOR = 0.65;
/** Open-Meteo answers at most this many points per elevation request. */
const OPEN_METEO_ELEVATION_BATCH = 100;

/** A typical long-haul cruise level, FL370. */
export const DEFAULT_CRUISE_ALTITUDE_FT = 37_000;
/** Track distance flown per 1,000 ft of climb, in nautical miles. */
export const DEFAULT_CLIMB_NM_PER_1000_FT = 3.5;
/**
 * Track distance per 1,000 ft of descent, in nautical miles: the pilots'
 * 3:1 rule, which is a 3° path.
 */
export const DEFAULT_DESCENT_NM_PER_1000_FT = 3;
/** Points along the route when the profile is modelled. */
export const DEFAULT_ALTITUDE_PROFILE_SAMPLES = 160;

export type AltitudeProfilePhase = "climb" | "cruise" | "descent";

export type AltitudeProfileSample = {
  /** Share of the route's distance from 0 (takeoff) to 1 (landing) */
  progress: number;
  /** Great-circle distance from the origin, in km */
  distanceKm: number;
  /** [longitude, latitude]; longitudes are unwrapped along the route */
  coordinates: Coordinates;
  /** Aircraft altitude above mean sea level, in feet */
  altitudeFt: number;
  /** Ground elevation under the aircraft, in feet, when terrain is known */
  terrainFt: number | null;
  /** Height above the ground (altitude minus terrain), in feet */
  clearanceFt: number | null;
  phase: AltitudeProfilePhase;
};

export type AltitudeProfilePoint = {
  progress: number;
  distanceKm: number;
  coordinates: Coordinates;
  altitudeFt: number;
};

export type FlightAltitudeProfileOptions = {
  /** Cruise altitude in feet (default: 37,000) */
  cruiseAltitudeFt?: number;
  /**
   * Your own aircraft altitudes in feet above sea level, evenly spaced from
   * takeoff to landing (a recorded track, a flight plan). Replaces the
   * modelled climb, cruise and descent.
   */
  altitudes?: readonly number[];
  /**
   * Ground elevation in meters, evenly spaced from the origin to the
   * destination, for example from `fetchTerrainElevation`.
   */
  terrain?: readonly number[];
  /** Points along the route for a modelled profile (default: 160, at least 16) */
  samples?: number;
  /** Time in the air, in minutes. Estimated from distance when omitted. */
  durationMinutes?: number;
  /** Climb gradient: nautical miles per 1,000 ft (default: 3.5) */
  climbNmPer1000Ft?: number;
  /** Descent gradient: nautical miles per 1,000 ft (default: 3, a 3° path) */
  descentNmPer1000Ft?: number;
  /** Runway elevation at the origin in feet (default: terrain, else 0) */
  fromElevationFt?: number;
  /** Runway elevation at the destination in feet (default: terrain, else 0) */
  toElevationFt?: number;
};

export type FlightAltitudeProfileResult = {
  from: Coordinates;
  to: Coordinates;
  /** Great-circle distance, in km */
  distanceKm: number;
  /** Time in the air, in minutes (given or estimated) */
  durationMinutes: number;
  /** Highest altitude on the profile, in feet */
  cruiseAltitudeFt: number;
  /** Evenly spaced points from takeoff to landing */
  samples: AltitudeProfileSample[];
  /** Where the climb ends: top of climb (TOC) */
  topOfClimb: AltitudeProfilePoint;
  /** Where the descent starts: top of descent (TOD) */
  topOfDescent: AltitudeProfilePoint;
  /** Whether ground elevation was supplied */
  hasTerrain: boolean;
  /** The highest ground under the route, when terrain is known */
  highestTerrain: (AltitudeProfilePoint & { terrainFt: number }) | null;
  /** The closest the aircraft gets to the ground between climb and descent */
  minimumCruiseClearance:
    | (AltitudeProfilePoint & { terrainFt: number; clearanceFt: number })
    | null;
  /** "model" for the built-in climb/cruise/descent, "altitudes" for yours */
  source: "model" | "altitudes";
};

export type AltitudeProfileReading = AltitudeProfileSample & {
  /** Distance left to the top of descent in km; null once descending */
  distanceToDescentKm: number | null;
  /** Estimated minutes to the top of descent; null once descending */
  minutesToDescent: number | null;
  /** Distance left to the destination, in km */
  distanceToGoKm: number;
  /** Estimated minutes since takeoff */
  minutesElapsed: number;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Value at `progress` (0–1) of a series evenly spaced over the route. */
function sampleSeries(values: readonly number[], progress: number) {
  if (values.length === 0) return 0;
  if (values.length === 1) return values[0];
  const position = clamp01(progress) * (values.length - 1);
  const index = Math.min(values.length - 2, Math.floor(position));
  return lerp(values[index], values[index + 1], position - index);
}

function finiteSeries(values: readonly number[] | undefined) {
  if (!values) return null;
  const finite = values.filter((value) => Number.isFinite(value));
  return finite.length >= 2 && finite.length === values.length ? values : null;
}

/**
 * Altitude at `distanceKm` on a modelled profile: a climb that is steep at
 * first and levels off at the top, a level cruise, and a straight descent.
 */
function modelAltitude(
  distanceKm: number,
  peakFt: number,
  fromFt: number,
  toFt: number,
  climbKm: number,
  descentStartKm: number,
  totalKm: number,
) {
  if (distanceKm <= climbKm && climbKm > 0) {
    const t = clamp01(distanceKm / climbKm);
    return fromFt + (peakFt - fromFt) * (1 - (1 - t) ** 1.8);
  }
  if (distanceKm >= descentStartKm && totalKm > descentStartKm) {
    const t = clamp01(
      (distanceKm - descentStartKm) / (totalKm - descentStartKm),
    );
    return peakFt + (toFt - peakFt) * t;
  }
  return peakFt;
}

/**
 * Minutes after takeoff at each distance, with climb and descent flown at a
 * lower ground speed than cruise, scaled to the whole flight time.
 */
function createClock(
  totalKm: number,
  climbKm: number,
  descentStartKm: number,
  durationMinutes: number,
) {
  const weight = (fromKm: number, toKm: number) => {
    const slow =
      Math.max(0, Math.min(toKm, climbKm) - fromKm) +
      Math.max(0, toKm - Math.max(fromKm, descentStartKm));
    const fast = Math.max(0, toKm - fromKm - slow);
    return fast + slow / CLIMB_DESCENT_SPEED_FACTOR;
  };
  const total = weight(0, totalKm) || 1;
  return (distanceKm: number) =>
    (weight(0, Math.min(totalKm, Math.max(0, distanceKm))) / total) *
    durationMinutes;
}

function point(
  from: Coordinates,
  to: Coordinates,
  progress: number,
  totalKm: number,
  path: readonly Coordinates[],
  altitudes: readonly number[],
  altitudeFt = sampleSeries(altitudes, progress),
): AltitudeProfilePoint {
  return {
    progress,
    distanceKm: progress * totalKm,
    coordinates: coordinatesAt(from, to, path, progress),
    altitudeFt,
  };
}

const DEG = Math.PI / 180;

/**
 * The point `progress` (0–1) of the way along the great circle from `from`
 * to `to`, by spherical interpolation, so it matches FlightRoute's aircraft
 * however coarse the altitude samples are. The longitude is unwrapped next to
 * the nearest path sample so it lines up with the profile's coordinates.
 */
function coordinatesAt(
  from: Coordinates,
  to: Coordinates,
  path: readonly Coordinates[],
  progress: number,
): Coordinates {
  const p = clamp01(progress);
  type Vector = [number, number, number];
  const toVector = ([lng, lat]: Coordinates): Vector => [
    Math.cos(lat * DEG) * Math.cos(lng * DEG),
    Math.cos(lat * DEG) * Math.sin(lng * DEG),
    Math.sin(lat * DEG),
  ];
  const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const start = toVector(from);
  const end = toVector(to);
  // Same angle and basis as sampleGreatCircle, from the original endpoints,
  // so near-antipodal routes pick the same great circle as the path.
  const angle = greatCircleDistanceKm(from, to) / EARTH_RADIUS_KM;
  const nearest = path[Math.round(p * (path.length - 1))];
  if (angle < 1e-9) return [from[0], from[1]];
  // Unit vector perpendicular to `start` towards `end`, built the same way
  // as sampleGreatCircle, including its stable choice of great circle for
  // (near-)antipodal ends, so this point lies on the sampled path.
  let toward: Vector = [
    end[0] - start[0] * dot(start, end),
    end[1] - start[1] * dot(start, end),
    end[2] - start[2] * dot(start, end),
  ];
  if (Math.sqrt(dot(toward, toward)) < 1e-9) {
    const reference: Vector =
      Math.abs(start[2]) > 0.999 ? [0, 1, 0] : [0, 0, 1];
    const d = dot(start, reference);
    toward = [
      reference[0] - start[0] * d,
      reference[1] - start[1] * d,
      reference[2] - start[2] * d,
    ];
  }
  const size = Math.sqrt(dot(toward, toward));
  const step = p * angle;
  const v = [0, 1, 2].map(
    (axis) =>
      start[axis] * Math.cos(step) + (toward[axis] / size) * Math.sin(step),
  );
  let lng = Math.atan2(v[1], v[0]) / DEG;
  const lat = Math.atan2(v[2], Math.sqrt(v[0] * v[0] + v[1] * v[1])) / DEG;
  while (lng - nearest[0] > 180) lng -= 360;
  while (lng - nearest[0] < -180) lng += 360;
  return [lng, lat];
}

/** Fewest points a modelled profile uses, so climb and descent stay visible. */
const MIN_MODEL_SAMPLES = 16;

/**
 * The vertical profile of a flight along its great circle: altitude, the
 * ground below and the clearance between them, with the top of climb (TOC)
 * and top of descent (TOD). Without `altitudes` the climb, cruise and
 * descent are modelled from typical gradients, which is an illustration,
 * not a flight plan.
 */
export function getFlightAltitudeProfile(
  fromRef: AirportRef,
  toRef: AirportRef,
  options: FlightAltitudeProfileOptions = {},
): FlightAltitudeProfileResult {
  const from = resolveAirport(fromRef);
  const to = resolveAirport(toRef);
  const totalKm = greatCircleDistanceKm(from, to);
  const terrainMeters = finiteSeries(options.terrain);
  const customAltitudes = finiteSeries(options.altitudes);
  const sampleCount = customAltitudes
    ? customAltitudes.length
    : Math.max(
        MIN_MODEL_SAMPLES,
        Math.round(options.samples ?? DEFAULT_ALTITUDE_PROFILE_SAMPLES),
      );
  const path = sampleGreatCircle(from, to, sampleCount);
  const terrainAt = (progress: number) =>
    terrainMeters
      ? sampleSeries(terrainMeters, progress) * FEET_PER_METER
      : null;

  let altitudes: number[];
  // The modelled peak, exact even where no sample lands on the level part.
  let modelPeakFt: number | null = null;
  let tocProgress: number;
  let todProgress: number;

  if (customAltitudes) {
    altitudes = [...customAltitudes];
    const peak = Math.max(...altitudes);
    const low = Math.min(altitudes[0], altitudes[altitudes.length - 1]);
    // "Level" is within 3% of the climb from the lowest end, so a recorded
    // track that wobbles at cruise still has one TOC and one TOD.
    const threshold = peak - Math.max(300, (peak - low) * 0.03);
    const first = altitudes.findIndex((value) => value >= threshold);
    let last = first;
    for (let index = altitudes.length - 1; index >= 0; index -= 1) {
      if (altitudes[index] >= threshold) {
        last = index;
        break;
      }
    }
    tocProgress = first / (sampleCount - 1);
    todProgress = last / (sampleCount - 1);
  } else {
    const cruise = Math.max(
      1_000,
      options.cruiseAltitudeFt ?? DEFAULT_CRUISE_ALTITUDE_FT,
    );
    const fromFt = options.fromElevationFt ?? terrainAt(0) ?? 0;
    const toFt = options.toElevationFt ?? terrainAt(1) ?? 0;
    const climbKmPerFt =
      ((options.climbNmPer1000Ft ?? DEFAULT_CLIMB_NM_PER_1000_FT) * KM_PER_NM) /
      1000;
    const descentKmPerFt =
      ((options.descentNmPer1000Ft ?? DEFAULT_DESCENT_NM_PER_1000_FT) *
        KM_PER_NM) /
      1000;
    // Never below either runway, whatever cruise altitude was asked for.
    let peak = Math.max(cruise, fromFt, toFt);
    // A short hop has no room to reach cruise: top out where the climb and
    // the descent meet.
    if (
      (peak - fromFt) * climbKmPerFt + (peak - toFt) * descentKmPerFt >
      totalKm
    ) {
      peak =
        (totalKm + fromFt * climbKmPerFt + toFt * descentKmPerFt) /
        (climbKmPerFt + descentKmPerFt);
      peak = Math.max(peak, fromFt, toFt);
    }
    const climbKm = Math.min(
      totalKm,
      Math.max(0, (peak - fromFt) * climbKmPerFt),
    );
    const descentKm = Math.min(
      totalKm - climbKm,
      Math.max(0, (peak - toFt) * descentKmPerFt),
    );
    const descentStartKm = totalKm - descentKm;
    altitudes = path.map((_, index) =>
      modelAltitude(
        (index / (sampleCount - 1)) * totalKm,
        peak,
        fromFt,
        toFt,
        climbKm,
        descentStartKm,
        totalKm,
      ),
    );
    modelPeakFt = peak;
    tocProgress = totalKm > 0 ? climbKm / totalKm : 0;
    todProgress = totalKm > 0 ? descentStartKm / totalKm : 1;
  }

  const durationMinutes =
    options.durationMinutes ??
    Math.max(1, Math.round((totalKm / CRUISE_SPEED_KMH) * 60));

  const samples: AltitudeProfileSample[] = path.map((coordinates, index) => {
    const progress = index / (sampleCount - 1);
    const altitudeFt = altitudes[index];
    const terrainFt = terrainAt(progress);
    return {
      progress,
      distanceKm: progress * totalKm,
      coordinates,
      altitudeFt,
      terrainFt,
      clearanceFt: terrainFt === null ? null : altitudeFt - terrainFt,
      phase:
        progress < tocProgress
          ? "climb"
          : progress > todProgress
            ? "descent"
            : "cruise",
    };
  });

  let highestTerrain: FlightAltitudeProfileResult["highestTerrain"] = null;
  let minimumCruiseClearance: FlightAltitudeProfileResult["minimumCruiseClearance"] =
    null;
  if (terrainMeters) {
    for (const sample of samples) {
      const terrainFt = sample.terrainFt as number;
      const clearanceFt = sample.clearanceFt as number;
      const base = {
        progress: sample.progress,
        distanceKm: sample.distanceKm,
        coordinates: sample.coordinates,
        altitudeFt: sample.altitudeFt,
      };
      if (!highestTerrain || terrainFt > highestTerrain.terrainFt) {
        highestTerrain = { ...base, terrainFt };
      }
      if (
        sample.phase === "cruise" &&
        (!minimumCruiseClearance ||
          clearanceFt < minimumCruiseClearance.clearanceFt)
      ) {
        minimumCruiseClearance = { ...base, terrainFt, clearanceFt };
      }
    }
  }

  return {
    from,
    to,
    distanceKm: totalKm,
    durationMinutes,
    cruiseAltitudeFt: modelPeakFt ?? Math.max(...altitudes),
    samples,
    topOfClimb: point(
      from,
      to,
      tocProgress,
      totalKm,
      path,
      altitudes,
      modelPeakFt ?? undefined,
    ),
    topOfDescent: point(
      from,
      to,
      todProgress,
      totalKm,
      path,
      altitudes,
      modelPeakFt ?? undefined,
    ),
    hasTerrain: Boolean(terrainMeters),
    highestTerrain,
    minimumCruiseClearance,
    source: customAltitudes ? "altitudes" : "model",
  };
}

/**
 * Everything at one point of the flight: position, altitude, ground,
 * clearance, and how far and how long until the top of descent.
 */
export function getAltitudeProfileAt(
  profile: FlightAltitudeProfileResult,
  progress: number,
): AltitudeProfileReading {
  const p = clamp01(progress);
  const { samples, distanceKm: totalKm, topOfClimb, topOfDescent } = profile;
  const position = p * (samples.length - 1);
  const index = Math.min(samples.length - 2, Math.floor(position));
  const t = position - index;
  const a = samples[index];
  const b = samples[index + 1];
  const altitudeFt = lerp(a.altitudeFt, b.altitudeFt, t);
  const terrainFt =
    a.terrainFt === null || b.terrainFt === null
      ? null
      : lerp(a.terrainFt, b.terrainFt, t);
  const distanceKm = p * totalKm;
  const clock = createClock(
    totalKm,
    topOfClimb.distanceKm,
    topOfDescent.distanceKm,
    profile.durationMinutes,
  );
  const beforeDescent = p < topOfDescent.progress;
  return {
    progress: p,
    distanceKm,
    coordinates: coordinatesAt(
      profile.from,
      profile.to,
      samples.map((sample) => sample.coordinates),
      p,
    ),
    altitudeFt,
    terrainFt,
    clearanceFt: terrainFt === null ? null : altitudeFt - terrainFt,
    phase:
      p < topOfClimb.progress ? "climb" : beforeDescent ? "cruise" : "descent",
    distanceToDescentKm: beforeDescent
      ? topOfDescent.distanceKm - distanceKm
      : null,
    minutesToDescent: beforeDescent
      ? clock(topOfDescent.distanceKm) - clock(distanceKm)
      : null,
    distanceToGoKm: totalKm - distanceKm,
    minutesElapsed: clock(distanceKm),
  };
}

export type FetchTerrainElevationOptions = {
  /** Elevation endpoint (default: Open-Meteo's free elevation API) */
  endpoint?: string;
  signal?: AbortSignal;
  /** Custom fetch, for tests or a proxy */
  fetcher?: typeof fetch;
};

const elevationCache = new Map<string, Promise<number[]>>();
const ELEVATION_CACHE_SIZE = 64;

/**
 * Ground elevation in meters for each [longitude, latitude], from Open-Meteo's
 * elevation API (Copernicus 90 m DEM; free, no API key, CORS enabled). Asks
 * for 100 points per request. Sea level reads as 0.
 */
export async function fetchTerrainElevation(
  points: readonly Coordinates[],
  {
    endpoint = "https://api.open-meteo.com/v1/elevation",
    signal,
    fetcher,
  }: FetchTerrainElevationOptions = {},
): Promise<number[]> {
  const batches: Promise<number[]>[] = [];
  for (
    let start = 0;
    start < points.length;
    start += OPEN_METEO_ELEVATION_BATCH
  ) {
    const batch = points.slice(start, start + OPEN_METEO_ELEVATION_BATCH);
    const params = new URLSearchParams({
      latitude: batch.map(([, lat]) => lat.toFixed(4)).join(","),
      longitude: batch
        .map(([lng]) => (((((lng + 180) % 360) + 360) % 360) - 180).toFixed(4))
        .join(","),
    });
    const url = `${endpoint}?${params}`;
    batches.push(requestElevation(url, batch.length, fetcher, signal));
  }
  return (await Promise.all(batches)).flat();
}

async function loadElevation(
  url: string,
  count: number,
  fetcher: typeof fetch,
  signal?: AbortSignal,
) {
  const response = await fetcher(url, { signal });
  if (!response.ok) {
    throw new Error(`Elevation request failed: ${response.status}`);
  }
  const body = (await response.json()) as { elevation?: unknown };
  const elevation = body.elevation;
  if (
    !Array.isArray(elevation) ||
    elevation.length !== count ||
    !elevation.every((value) => typeof value === "number")
  ) {
    throw new Error("Elevation response has no elevation for every point");
  }
  return elevation as number[];
}

function requestElevation(
  url: string,
  count: number,
  fetcher: typeof fetch | undefined,
  signal: AbortSignal | undefined,
): Promise<number[]> {
  // A custom fetcher may answer differently, so it bypasses the cache.
  if (fetcher) return loadElevation(url, count, fetcher, signal);
  let request = elevationCache.get(url);
  if (!request) {
    request = loadElevation(url, count, fetch);
    request.catch(() => elevationCache.delete(url));
    elevationCache.set(url, request);
    if (elevationCache.size > ELEVATION_CACHE_SIZE) {
      elevationCache.delete(elevationCache.keys().next().value as string);
    }
  }
  if (!signal) return request;
  // Aborting stops this caller waiting, not the shared request.
  return new Promise((resolve, reject) => {
    const abort = () =>
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    request
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

/**
 * Ground elevation along a route's great circle, `count` evenly spaced
 * points from origin to destination, in meters: ready for the `terrain`
 * option of `getFlightAltitudeProfile`.
 */
export function fetchRouteTerrain(
  from: AirportRef,
  to: AirportRef,
  count = DEFAULT_ALTITUDE_PROFILE_SAMPLES,
  options?: FetchTerrainElevationOptions,
): Promise<number[]> {
  return fetchTerrainElevation(
    sampleGreatCircle(resolveAirport(from), resolveAirport(to), count),
    options,
  );
}
