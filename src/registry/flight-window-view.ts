/**
 * Window-seat guide: what a passenger can see out of each side of the
 * aircraft along a timed great-circle flight (sunrise and sunset, landmarks
 * passed in daylight, and stretches where the aurora may show), plus which
 * side to sit on. Pure math with no dependencies, so it also runs on the
 * server.
 */

import {
  bearingBetween,
  cumulativeLengths,
  getFlightSunEvents,
  getSunElevation,
  haversineKm,
  interpolatePath,
  SUN_HORIZON_DEGREES,
  toTimestamp,
  type SunTime,
} from "./flight-sun";

type Coordinates = [number, number];

const DEG = Math.PI / 180;

export type WindowSide = "left" | "right";
/** `both` means the aircraft passes right over it: either side works. */
export type WindowViewSide = WindowSide | "both";

export type WindowViewLandmarkKind =
  | "mountain"
  | "volcano"
  | "ice"
  | "island"
  | "lake"
  | "desert"
  | "canyon"
  | "reef"
  | "range"
  | "city";

export type WindowViewLandmark = {
  /** Stable id, used for keys */
  id: string;
  /** Display name */
  name: string;
  /** [longitude, latitude] of the landmark (or the center of an area) */
  coordinates: Coordinates;
  kind: WindowViewLandmarkKind;
  /**
   * Rough extent in km for large features such as an ice sheet or a range.
   * Distance is measured to the edge of this circle (default: 0, a point).
   */
  radiusKm?: number;
  /** How much the landmark counts toward the seat recommendation (default: 3) */
  weight?: number;
};

/**
 * Landmarks that are often seen from long-haul flights. Areas use a
 * `radiusKm`, so a route that clips Greenland's coast still counts.
 */
export const WINDOW_VIEW_LANDMARKS: readonly WindowViewLandmark[] = [
  {
    id: "fuji",
    name: "Mt Fuji",
    coordinates: [138.7274, 35.3606],
    kind: "volcano",
    weight: 4,
  },
  {
    id: "yushan",
    name: "Yushan (Jade Mountain)",
    coordinates: [120.9573, 23.47],
    kind: "mountain",
  },
  {
    id: "everest",
    name: "Mt Everest",
    coordinates: [86.925, 27.9881],
    kind: "mountain",
    weight: 4,
  },
  { id: "k2", name: "K2", coordinates: [76.5133, 35.8825], kind: "mountain" },
  {
    id: "himalaya",
    name: "Himalaya",
    coordinates: [84.5, 28.6],
    kind: "range",
    radiusKm: 250,
  },
  {
    id: "alps",
    name: "The Alps",
    coordinates: [9.5, 46.3],
    kind: "range",
    radiusKm: 200,
    weight: 4,
  },
  {
    id: "mont-blanc",
    name: "Mont Blanc",
    coordinates: [6.8652, 45.8326],
    kind: "mountain",
  },
  {
    id: "elbrus",
    name: "Mt Elbrus",
    coordinates: [42.4392, 43.3499],
    kind: "mountain",
  },
  {
    id: "ararat",
    name: "Mt Ararat",
    coordinates: [44.2983, 39.7019],
    kind: "volcano",
  },
  {
    id: "etna",
    name: "Mt Etna",
    coordinates: [14.9934, 37.751],
    kind: "volcano",
  },
  {
    id: "kilimanjaro",
    name: "Kilimanjaro",
    coordinates: [37.3556, -3.0674],
    kind: "volcano",
    weight: 4,
  },
  {
    id: "kenya",
    name: "Mt Kenya",
    coordinates: [37.3084, -0.1521],
    kind: "mountain",
  },
  {
    id: "sahara",
    name: "Sahara",
    coordinates: [10, 23],
    kind: "desert",
    radiusKm: 1200,
    weight: 2,
  },
  {
    id: "greenland",
    name: "Greenland ice sheet",
    coordinates: [-41, 72.5],
    kind: "ice",
    radiusKm: 650,
    weight: 4,
  },
  {
    id: "iceland",
    name: "Iceland",
    coordinates: [-18.6, 64.96],
    kind: "island",
    radiusKm: 200,
  },
  {
    id: "svalbard",
    name: "Svalbard",
    coordinates: [17, 78.6],
    kind: "island",
    radiusKm: 220,
  },
  {
    id: "baikal",
    name: "Lake Baikal",
    coordinates: [108.2, 53.5],
    kind: "lake",
    radiusKm: 180,
  },
  {
    id: "gobi",
    name: "Gobi Desert",
    coordinates: [105, 43],
    kind: "desert",
    radiusKm: 500,
    weight: 2,
  },
  {
    id: "klyuchevskaya",
    name: "Klyuchevskaya Sopka",
    coordinates: [160.6385, 56.056],
    kind: "volcano",
  },
  {
    id: "denali",
    name: "Denali",
    coordinates: [-151.0074, 63.0692],
    kind: "mountain",
    weight: 4,
  },
  {
    id: "rainier",
    name: "Mt Rainier",
    coordinates: [-121.7603, 46.8529],
    kind: "volcano",
  },
  {
    id: "shasta",
    name: "Mt Shasta",
    coordinates: [-122.1949, 41.4092],
    kind: "volcano",
  },
  {
    id: "grand-canyon",
    name: "Grand Canyon",
    coordinates: [-112.1129, 36.1069],
    kind: "canyon",
    weight: 4,
  },
  {
    id: "rockies",
    name: "Rocky Mountains",
    coordinates: [-114.5, 49.5],
    kind: "range",
    radiusKm: 300,
    weight: 2,
  },
  {
    id: "popocatepetl",
    name: "Popocatépetl",
    coordinates: [-98.6228, 19.0225],
    kind: "volcano",
  },
  {
    id: "aconcagua",
    name: "Aconcagua",
    coordinates: [-70.0109, -32.6532],
    kind: "mountain",
    weight: 4,
  },
  {
    id: "andes-patagonia",
    name: "Patagonian Andes",
    coordinates: [-73.2, -49.3],
    kind: "range",
    radiusKm: 250,
  },
  {
    id: "uluru",
    name: "Uluru",
    coordinates: [131.0369, -25.3444],
    kind: "mountain",
    weight: 4,
  },
  {
    id: "great-barrier-reef",
    name: "Great Barrier Reef",
    coordinates: [147.7, -18.3],
    kind: "reef",
    radiusKm: 250,
  },
  {
    id: "aoraki",
    name: "Aoraki / Mt Cook",
    coordinates: [170.1418, -43.595],
    kind: "mountain",
  },
];

/**
 * North geomagnetic (dipole) pole, IGRF-14 for 2025. The south pole is its
 * antipode.
 */
export const GEOMAGNETIC_NORTH_POLE: Coordinates = [-72.6, 80.8];
/** Geomagnetic latitude where the auroral oval usually sits. */
const AURORAL_OVAL_LATITUDE = 67;

/** Geomagnetic latitude of a point on a centered-dipole model. */
export function getGeomagneticLatitude(coordinates: Coordinates): number {
  const [poleLongitude, poleLatitude] = GEOMAGNETIC_NORTH_POLE;
  const latitude = coordinates[1] * DEG;
  const sine =
    Math.sin(latitude) * Math.sin(poleLatitude * DEG) +
    Math.cos(latitude) *
      Math.cos(poleLatitude * DEG) *
      Math.cos((coordinates[0] - poleLongitude) * DEG);
  return Math.asin(Math.max(-1, Math.min(1, sine))) / DEG;
}

function wrapDegrees(value: number) {
  return ((value % 360) + 360) % 360;
}

function wrapLongitude(value: number) {
  return wrapDegrees(value + 180) - 180;
}

function sideOf(relativeBearing: number): WindowSide {
  return wrapDegrees(relativeBearing) < 180 ? "right" : "left";
}

type WindowViewEventBase = {
  /** Stable key for lists and markers */
  id: string;
  /** Where the aircraft is: [longitude, latitude] */
  coordinates: Coordinates;
  /** Fraction of the flight completed, from 0 to 1 */
  progress: number;
  time: Date;
  minutesAfterDeparture: number;
  /** Window to look out of, facing forward */
  side: WindowViewSide;
  /**
   * Bearing of the target relative to the heading, in degrees clockwise
   * (90 = straight out the right window, 270 = the left)
   */
  relativeBearing: number;
};

export type WindowViewSunEvent = WindowViewEventBase & {
  kind: "sunrise" | "sunset";
  side: WindowSide;
};

export type WindowViewLandmarkEvent = WindowViewEventBase & {
  kind: "landmark";
  landmark: WindowViewLandmark;
  /** Closest distance from the aircraft to the landmark (or its edge), km */
  distanceKm: number;
  /** Sun elevation at the aircraft when it passes, in degrees */
  sunElevation: number;
};

export type WindowViewAuroraEvent = WindowViewEventBase & {
  kind: "aurora";
  side: WindowSide;
  /** Where the dark, high-latitude stretch ends */
  endProgress: number;
  endTime: Date;
  endMinutesAfterDeparture: number;
  /** The stretch itself, for drawing on the map */
  path: Coordinates[];
  /** Highest geomagnetic latitude reached (absolute value), in degrees */
  peakGeomagneticLatitude: number;
  hemisphere: "north" | "south";
};

export type WindowViewEvent =
  | WindowViewSunEvent
  | WindowViewLandmarkEvent
  | WindowViewAuroraEvent;

export type WindowViewSideSummary = {
  /** Weighted score used for the recommendation */
  score: number;
  /** Number of events visible from this side (including `both`) */
  count: number;
};

export type WindowViewGuideResult = {
  /** Every event in flight order */
  events: WindowViewEvent[];
  left: WindowViewSideSummary;
  right: WindowViewSideSummary;
  /** The side with more to see, or null when it's a tie */
  recommendedSide: WindowSide | null;
  /** Window seat letter for the recommended side, or null on a tie */
  recommendedSeat: string | null;
  departure: Date;
  durationMinutes: number;
};

export type WindowViewGuideOptions = {
  /** Departure time: a Date, ISO string, or Unix milliseconds */
  departure: SunTime;
  /** Time in the air, in minutes */
  durationMinutes: number;
  /**
   * Sun elevation that counts as sunrise or sunset, in degrees
   * (default: -0.833). About -4 matches the horizon from cruising altitude.
   */
  horizon?: number;
  /** Landmarks to look for (default: `WINDOW_VIEW_LANDMARKS`) */
  landmarks?: readonly WindowViewLandmark[];
  /** Only list landmarks within this distance of the route, in km (default: 150) */
  maxLandmarkDistanceKm?: number;
  /**
   * Lowest sun elevation, in degrees, at which a landmark counts as visible
   * (default: 0, the sun above the horizon)
   */
  landmarkMinSunElevation?: number;
  /** Look for aurora on dark, high-latitude stretches (default: true) */
  aurora?: boolean;
  /** Absolute geomagnetic latitude where aurora becomes likely (default: 60) */
  auroraLatitude?: number;
  /**
   * The sky has to be at least this dark for aurora: sun elevation in
   * degrees (default: -12, nautical twilight)
   */
  auroraMaxSunElevation?: number;
  /** Window seat letters (default: A on the left, K on the right) */
  seatLetters?: { left: string; right: string };
};

const SUN_EVENT_WEIGHT = 2;
const DEFAULT_LANDMARK_WEIGHT = 3;
const AURORA_BASE_WEIGHT = 2;

function landmarkDistanceKm(
  position: Coordinates,
  landmark: WindowViewLandmark,
) {
  return Math.max(
    0,
    haversineKm(position, landmark.coordinates) - (landmark.radiusKm ?? 0),
  );
}

/**
 * Work out what each side of the aircraft sees on a flight. `path` is the
 * route sampled along the great circle (longitudes may be unwrapped past
 * ±180°), flown at constant speed from `departure` for `durationMinutes`.
 */
export function getWindowViewGuide(
  path: readonly Coordinates[],
  {
    departure,
    durationMinutes,
    horizon = SUN_HORIZON_DEGREES,
    landmarks = WINDOW_VIEW_LANDMARKS,
    maxLandmarkDistanceKm = 150,
    landmarkMinSunElevation = 0,
    aurora = true,
    auroraLatitude = 60,
    auroraMaxSunElevation = -12,
    seatLetters = { left: "A", right: "K" },
  }: WindowViewGuideOptions,
): WindowViewGuideResult {
  const start = toTimestamp(departure);
  const empty: WindowViewGuideResult = {
    events: [],
    left: { score: 0, count: 0 },
    right: { score: 0, count: 0 },
    recommendedSide: null,
    recommendedSeat: null,
    departure: new Date(start),
    durationMinutes,
  };
  if (path.length < 2 || !(durationMinutes > 0)) return empty;

  const durationMs = durationMinutes * 60_000;
  const lengths = cumulativeLengths(path);
  const totalKm = lengths[lengths.length - 1];
  const at = (progress: number) => interpolatePath(path, lengths, progress);
  const timeAt = (progress: number) => start + progress * durationMs;
  const minutesAt = (progress: number) =>
    Math.round((progress * durationMs) / 60_000);
  const events: WindowViewEvent[] = [];

  // Sunrise and sunset.
  for (const sun of getFlightSunEvents(path, {
    departure: start,
    durationMinutes,
    horizon,
  })) {
    events.push({
      id: `${sun.type}-${sun.progress.toFixed(4)}`,
      kind: sun.type,
      coordinates: sun.coordinates,
      progress: sun.progress,
      time: sun.time,
      minutesAfterDeparture: sun.minutesAfterDeparture,
      side: sun.side,
      relativeBearing: sun.relativeBearing,
    });
  }

  // Landmarks: closest approach on a ~10 km grid, then refined.
  const gridSteps = Math.max(64, Math.min(2000, Math.ceil(totalKm / 10)));
  const grid = Array.from({ length: gridSteps + 1 }, (_, index) => {
    const progress = index / gridSteps;
    return { progress, ...at(progress) };
  });
  for (const landmark of landmarks) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < grid.length; index += 1) {
      const distance = landmarkDistanceKm(grid[index].coordinates, landmark);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    // Quick reject: a grid point is never more than half a step from the
    // true closest point.
    if (bestDistance > maxLandmarkDistanceKm + totalKm / gridSteps) continue;

    let progress: number;
    if (bestDistance === 0) {
      // Flying over an area: use the middle of the stretch inside it.
      let last = bestIndex;
      while (
        last + 1 < grid.length &&
        landmarkDistanceKm(grid[last + 1].coordinates, landmark) === 0
      ) {
        last += 1;
      }
      progress = (grid[bestIndex].progress + grid[last].progress) / 2;
    } else {
      // Golden-section search between the neighboring grid points.
      let low = grid[Math.max(0, bestIndex - 1)].progress;
      let high = grid[Math.min(grid.length - 1, bestIndex + 1)].progress;
      const ratio = (Math.sqrt(5) - 1) / 2;
      for (let step = 0; step < 24; step += 1) {
        const a = high - ratio * (high - low);
        const b = low + ratio * (high - low);
        if (
          landmarkDistanceKm(at(a).coordinates, landmark) <
          landmarkDistanceKm(at(b).coordinates, landmark)
        ) {
          high = b;
        } else {
          low = a;
        }
      }
      progress = (low + high) / 2;
    }

    const { coordinates, heading } = at(progress);
    const distanceKm = landmarkDistanceKm(coordinates, landmark);
    if (distanceKm > maxLandmarkDistanceKm) continue;
    // Skip the first and last few minutes: the aircraft is still climbing
    // out of, or descending into, the airport.
    const minutes = progress * durationMinutes;
    if (minutes < 5 || minutes > durationMinutes - 5) continue;
    const time = timeAt(progress);
    const sunElevation = getSunElevation(coordinates, time);
    if (sunElevation < landmarkMinSunElevation) continue;

    const relativeBearing = wrapDegrees(
      bearingBetween(coordinates, landmark.coordinates) - heading,
    );
    // Right underneath (or inside an area): visible from both sides.
    const overhead =
      distanceKm === 0 || haversineKm(coordinates, landmark.coordinates) < 15;
    events.push({
      id: `landmark-${landmark.id}`,
      kind: "landmark",
      landmark,
      coordinates: [wrapLongitude(coordinates[0]), coordinates[1]],
      progress,
      time: new Date(time),
      minutesAfterDeparture: minutesAt(progress),
      side: overhead ? "both" : sideOf(relativeBearing),
      relativeBearing: Math.round(relativeBearing),
      distanceKm: Math.round(distanceKm),
      sunElevation: Math.round(sunElevation * 10) / 10,
    });
  }

  // Aurora: dark sky at high geomagnetic latitude, sampled every ~5 minutes.
  if (aurora) {
    const samples = Math.max(64, Math.ceil(durationMinutes / 5));
    type AuroraSample = {
      progress: number;
      coordinates: Coordinates;
      geomagnetic: number;
      side: WindowSide;
    };
    let run: AuroraSample[] = [];
    const flush = () => {
      if (run.length === 0) return;
      const first = run[0];
      const last = run[run.length - 1];
      const middle = run[Math.floor(run.length / 2)];
      const rightVotes = run.filter((sample) => sample.side === "right").length;
      const side: WindowSide = rightVotes * 2 >= run.length ? "right" : "left";
      const middleState = at(middle.progress);
      const peak = Math.max(
        ...run.map((sample) => Math.abs(sample.geomagnetic)),
      );
      events.push({
        id: `aurora-${first.progress.toFixed(4)}`,
        kind: "aurora",
        coordinates: [
          wrapLongitude(middle.coordinates[0]),
          middle.coordinates[1],
        ],
        progress: first.progress,
        time: new Date(timeAt(first.progress)),
        minutesAfterDeparture: minutesAt(first.progress),
        endProgress: last.progress,
        endTime: new Date(timeAt(last.progress)),
        endMinutesAfterDeparture: minutesAt(last.progress),
        side,
        relativeBearing: Math.round(
          wrapDegrees(
            bearingBetween(
              middleState.coordinates,
              auroraTarget(middle.coordinates, middle.geomagnetic),
            ) - middleState.heading,
          ),
        ),
        path: run.map((sample) => sample.coordinates),
        peakGeomagneticLatitude: Math.round(peak * 10) / 10,
        hemisphere: middle.geomagnetic >= 0 ? "north" : "south",
      });
      run = [];
    };

    for (let index = 0; index <= samples; index += 1) {
      const progress = index / samples;
      const { coordinates, heading } = at(progress);
      const geomagnetic = getGeomagneticLatitude(coordinates);
      const dark =
        getSunElevation(coordinates, timeAt(progress)) <= auroraMaxSunElevation;
      if (dark && Math.abs(geomagnetic) >= auroraLatitude) {
        const relative = wrapDegrees(
          bearingBetween(coordinates, auroraTarget(coordinates, geomagnetic)) -
            heading,
        );
        run.push({
          progress,
          coordinates,
          geomagnetic,
          side: sideOf(relative),
        });
      } else {
        flush();
      }
    }
    flush();
  }

  events.sort((a, b) => a.progress - b.progress);

  const left: WindowViewSideSummary = { score: 0, count: 0 };
  const right: WindowViewSideSummary = { score: 0, count: 0 };
  for (const event of events) {
    let weight = SUN_EVENT_WEIGHT;
    if (event.kind === "landmark") {
      weight = event.landmark.weight ?? DEFAULT_LANDMARK_WEIGHT;
    } else if (event.kind === "aurora") {
      weight =
        AURORA_BASE_WEIGHT +
        (event.endMinutesAfterDeparture - event.minutesAfterDeparture) / 60;
    }
    if (event.side !== "right") {
      left.score += weight;
      left.count += 1;
    }
    if (event.side !== "left") {
      right.score += weight;
      right.count += 1;
    }
  }
  left.score = Math.round(left.score * 10) / 10;
  right.score = Math.round(right.score * 10) / 10;

  const recommendedSide =
    left.score === right.score
      ? null
      : left.score > right.score
        ? "left"
        : "right";

  return {
    events,
    left,
    right,
    recommendedSide,
    recommendedSeat: recommendedSide ? seatLetters[recommendedSide] : null,
    departure: new Date(start),
    durationMinutes,
  };
}

/**
 * A point to look toward for the aurora: the auroral oval sits near 67°
 * geomagnetic, so look poleward below it and equatorward above it.
 */
function auroraTarget(position: Coordinates, geomagnetic: number): Coordinates {
  const north = geomagnetic >= 0;
  const pole: Coordinates = north
    ? GEOMAGNETIC_NORTH_POLE
    : [GEOMAGNETIC_NORTH_POLE[0] + 180, -GEOMAGNETIC_NORTH_POLE[1]];
  const poleward = Math.abs(geomagnetic) < AURORAL_OVAL_LATITUDE;
  return poleward ? pole : [pole[0] + 180, -pole[1]];
}

/** Hours and minutes, e.g. "2h 10m". */
export function formatWindowViewTime(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return hours > 0 ? `${hours}h ${String(rest).padStart(2, "0")}m` : `${rest}m`;
}
