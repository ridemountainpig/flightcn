/**
 * Low-precision solar position math (good to roughly 0.1°, well within a
 * pixel on a world map) plus helpers that find sunrise and sunset along a
 * moving flight. No dependencies, so it runs on the server as well.
 */

type Coordinates = [number, number];

const DEG = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
/** Julian date of the Unix epoch. */
const JULIAN_UNIX_EPOCH = 2_440_587.5;
/** Julian date of J2000.0. */
const J2000 = 2_451_545;

/**
 * Sun elevation, in degrees, of the standard sunrise and sunset: the upper
 * limb touching a sea-level horizon after atmospheric refraction.
 */
export const SUN_HORIZON_DEGREES = -0.833;

export type SunTime = Date | string | number;

export type SubsolarPoint = {
  /** Longitude where the sun is directly overhead, in degrees (-180 to 180) */
  longitude: number;
  /** Latitude where the sun is directly overhead (the solar declination) */
  latitude: number;
};

export function toTimestamp(time: SunTime): number {
  const timestamp =
    time instanceof Date ? time.getTime() : new Date(time).getTime();
  if (Number.isNaN(timestamp)) {
    throw new Error(`Invalid time: "${String(time)}"`);
  }
  return timestamp;
}

function wrapDegrees(value: number) {
  return ((value % 360) + 360) % 360;
}

function wrapLongitude(value: number) {
  return wrapDegrees(value + 180) - 180;
}

/** The point on Earth where the sun is at the zenith at `time`. */
export function getSubsolarPoint(time: SunTime): SubsolarPoint {
  const days = toTimestamp(time) / MS_PER_DAY + JULIAN_UNIX_EPOCH - J2000;

  const meanLongitude = wrapDegrees(280.46 + 0.9856474 * days);
  const meanAnomaly = wrapDegrees(357.528 + 0.9856003 * days) * DEG;
  const eclipticLongitude =
    (meanLongitude +
      1.915 * Math.sin(meanAnomaly) +
      0.02 * Math.sin(2 * meanAnomaly)) *
    DEG;
  const obliquity = (23.439 - 0.0000004 * days) * DEG;

  const rightAscension =
    Math.atan2(
      Math.cos(obliquity) * Math.sin(eclipticLongitude),
      Math.cos(eclipticLongitude),
    ) / DEG;
  const declination =
    Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude)) / DEG;
  const siderealTime = wrapDegrees(280.46061837 + 360.98564736629 * days);

  return {
    longitude: wrapLongitude(rightAscension - siderealTime),
    latitude: declination,
  };
}

/** Sun elevation above the horizon, in degrees, at a point and time. */
export function getSunElevation(
  coordinates: Coordinates,
  time: SunTime,
  subsolar: SubsolarPoint = getSubsolarPoint(time),
): number {
  const latitude = coordinates[1] * DEG;
  const declination = subsolar.latitude * DEG;
  const hourAngle = (coordinates[0] - subsolar.longitude) * DEG;
  const sine =
    Math.sin(latitude) * Math.sin(declination) +
    Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);
  return Math.asin(Math.max(-1, Math.min(1, sine))) / DEG;
}

/** Compass bearing of the sun (0 = north, 90 = east) from a point. */
export function getSunAzimuth(
  coordinates: Coordinates,
  time: SunTime,
  subsolar: SubsolarPoint = getSubsolarPoint(time),
): number {
  const latitude = coordinates[1] * DEG;
  const declination = subsolar.latitude * DEG;
  const deltaLongitude = (subsolar.longitude - coordinates[0]) * DEG;
  const azimuth = Math.atan2(
    Math.sin(deltaLongitude) * Math.cos(declination),
    Math.cos(latitude) * Math.sin(declination) -
      Math.sin(latitude) * Math.cos(declination) * Math.cos(deltaLongitude),
  );
  return wrapDegrees(azimuth / DEG);
}

/**
 * Latitude of the day/night line (sun elevation 0°) along each meridian, from
 * -180° to 180°. Close the ring over `nightPole` to get the night polygon.
 */
export function getTerminatorLine(
  time: SunTime,
  step = 1,
): { coordinates: Coordinates[]; nightPole: 90 | -90 } {
  const subsolar = getSubsolarPoint(time);
  // At the equinox the line runs through both poles: nudge the declination
  // so the polygon still closes over one of them.
  const declination =
    Math.abs(subsolar.latitude) < 0.01
      ? subsolar.latitude < 0
        ? -0.01
        : 0.01
      : subsolar.latitude;
  const tanDeclination = Math.tan(declination * DEG);
  const coordinates: Coordinates[] = [];
  const count = Math.max(2, Math.ceil(360 / step));
  for (let index = 0; index <= count; index += 1) {
    const longitude = -180 + (index * 360) / count;
    const hourAngle = (longitude - subsolar.longitude) * DEG;
    const latitude = Math.atan(-Math.cos(hourAngle) / tanDeclination) / DEG;
    coordinates.push([longitude, latitude]);
  }
  return { coordinates, nightPole: declination > 0 ? -90 : 90 };
}

export type SunEventType = "sunrise" | "sunset";

export type SunEvent = {
  type: SunEventType;
  /** Where on the route the sun crosses the horizon: [longitude, latitude] */
  coordinates: Coordinates;
  /** Fraction of the flight completed at the event, from 0 to 1 */
  progress: number;
  /** The moment of the event */
  time: Date;
  /** Minutes after departure */
  minutesAfterDeparture: number;
  /** Which side of the aircraft the sun is on, facing forward */
  side: "left" | "right";
  /**
   * Sun bearing relative to the aircraft's heading, in degrees clockwise
   * (0 = dead ahead, 90 = right wing, 270 = left wing)
   */
  relativeBearing: number;
};

export type FlightSunEventsOptions = {
  /** Departure time: a Date, ISO string, or Unix milliseconds */
  departure: SunTime;
  /** Time in the air, in minutes */
  durationMinutes: number;
  /**
   * Sun elevation, in degrees, that counts as the horizon
   * (default: -0.833, the standard sunrise and sunset). At cruising altitude
   * the horizon dips by about 3°, so -4 matches what passengers see.
   */
  horizon?: number;
};

/** Initial great-circle bearing from `a` to `b`, in degrees (0 = north). */
export function bearingBetween(a: Coordinates, b: Coordinates) {
  const latitudeA = a[1] * DEG;
  const latitudeB = b[1] * DEG;
  const deltaLongitude = (b[0] - a[0]) * DEG;
  const y = Math.sin(deltaLongitude) * Math.cos(latitudeB);
  const x =
    Math.cos(latitudeA) * Math.sin(latitudeB) -
    Math.sin(latitudeA) * Math.cos(latitudeB) * Math.cos(deltaLongitude);
  return wrapDegrees(Math.atan2(y, x) / DEG);
}

export function haversineKm(a: Coordinates, b: Coordinates) {
  const deltaLatitude = (b[1] - a[1]) * DEG;
  const deltaLongitude = (b[0] - a[0]) * DEG;
  const h =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(a[1] * DEG) *
      Math.cos(b[1] * DEG) *
      Math.sin(deltaLongitude / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function cumulativeLengths(path: readonly Coordinates[]) {
  const lengths = [0];
  for (let index = 1; index < path.length; index += 1) {
    lengths.push(
      lengths[index - 1] + haversineKm(path[index - 1], path[index]),
    );
  }
  return lengths;
}

/**
 * Position at a fraction of the path's length, measured by distance (like
 * the animated aircraft) so uneven or duplicate seam points don't skew it.
 */
export function interpolatePath(
  path: readonly Coordinates[],
  lengths: readonly number[],
  progress: number,
) {
  const total = lengths[lengths.length - 1];
  const target = Math.max(0, Math.min(1, progress)) * total;
  let index = 0;
  if (total > 0) {
    // First segment whose end reaches the target and has positive length.
    let low = 1;
    let high = path.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (lengths[middle] < target) low = middle + 1;
      else high = middle;
    }
    index = low - 1;
  } else {
    index = Math.min(Math.floor(progress * (path.length - 1)), path.length - 2);
  }
  const start = path[index];
  const end = path[index + 1];
  const span = lengths[index + 1] - lengths[index];
  const fraction = span > 0 ? (target - lengths[index]) / span : 0;
  return {
    coordinates: [
      start[0] + (end[0] - start[0]) * fraction,
      start[1] + (end[1] - start[1]) * fraction,
    ] as Coordinates,
    heading: bearingBetween(start, end),
  };
}

/**
 * Find every sunrise and sunset seen along a flight path. `path` is the
 * route sampled at even distances (as great-circle generators return it,
 * longitudes may be unwrapped past ±180°), flown at constant speed from
 * `departure` for `durationMinutes`.
 */
export function getFlightSunEvents(
  path: readonly Coordinates[],
  {
    departure,
    durationMinutes,
    horizon = SUN_HORIZON_DEGREES,
  }: FlightSunEventsOptions,
): SunEvent[] {
  if (path.length < 2 || !(durationMinutes > 0)) return [];
  const start = toTimestamp(departure);
  const durationMs = durationMinutes * 60_000;
  const lengths = cumulativeLengths(path);

  const relativeElevation = (progress: number) => {
    const time = start + progress * durationMs;
    return (
      getSunElevation(
        interpolatePath(path, lengths, progress).coordinates,
        time,
      ) - horizon
    );
  };

  // Sample often enough that a sunrise and sunset can't both hide between
  // two samples: at most every 5 minutes of flight and every route point.
  const samples = Math.max(path.length - 1, Math.ceil(durationMinutes / 5), 16);
  const events: SunEvent[] = [];
  let previousProgress = 0;
  let previousValue = relativeElevation(0);

  for (let index = 1; index <= samples; index += 1) {
    const progress = index / samples;
    const value = relativeElevation(progress);
    if (previousValue < 0 !== value < 0) {
      let low = previousProgress;
      let high = progress;
      let lowValue = previousValue;
      for (let step = 0; step < 30; step += 1) {
        const middle = (low + high) / 2;
        const middleValue = relativeElevation(middle);
        if (lowValue < 0 === middleValue < 0) {
          low = middle;
          lowValue = middleValue;
        } else {
          high = middle;
        }
      }
      const eventProgress = (low + high) / 2;
      const time = start + eventProgress * durationMs;
      const { coordinates, heading } = interpolatePath(
        path,
        lengths,
        eventProgress,
      );
      const relativeAzimuth = wrapDegrees(
        getSunAzimuth(coordinates, time) - heading,
      );
      events.push({
        type: value > previousValue ? "sunrise" : "sunset",
        coordinates: [wrapLongitude(coordinates[0]), coordinates[1]],
        progress: eventProgress,
        time: new Date(time),
        minutesAfterDeparture: Math.round(
          (eventProgress * durationMs) / 60_000,
        ),
        side: relativeAzimuth < 180 ? "right" : "left",
        relativeBearing: Math.round(relativeAzimuth),
      });
    }
    previousProgress = progress;
    previousValue = value;
  }

  return events;
}
