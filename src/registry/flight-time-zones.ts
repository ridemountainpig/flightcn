/**
 * Time zone helpers for a flight: local departure and arrival times, the
 * time difference, the time zones and date line the route crosses, and
 * simple jet lag tips. Uses the browser's Intl time zone data, so daylight
 * saving time is handled for any date. No dependencies, so it also runs on
 * the server.
 */

import type { AirportRef } from "./flight-airports";
import { getAirportInfo, resolveAirport } from "./flight-airports-utils";
import { getAirportTimeZones } from "./flight-time-zones-data";

type Coordinates = [number, number];

export type FlightTimeInput = Date | string | number;

const DEG = Math.PI / 180;
const EARTH_RADIUS_KM = 6371;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** Same cruise estimate as the FlightRoute tooltip. */
const CRUISE_SPEED_KMH = 850;
/** Samples along the great circle when looking for crossings. */
const ROUTE_SAMPLES = 256;

/**
 * Simplified International Date Line as [longitude, latitude], west of 180°
 * written as negative longitudes. Accurate to the island groups it bends
 * around (Aleutians, Kiribati, Samoa, Tonga), not to the exact treaty points.
 */
export const INTERNATIONAL_DATE_LINE: readonly Coordinates[] = [
  [180, 90],
  [180, 75],
  [-169, 68.2],
  [-169, 65.5],
  [-170.4, 63.5],
  [170, 52.5],
  [180, 47.8],
  [180, 5.5],
  [-150, 5.5],
  [-150, -12],
  [-171.2, -12],
  [-171.2, -15],
  [-172.5, -45],
  [180, -51.2],
  [180, -90],
];

/** IANA time zone of an airport in the built-in database. */
export function getAirportTimeZone(code: string): string | undefined {
  return getAirportTimeZones()[code.toUpperCase()];
}

/**
 * Nautical time zone for a longitude: whole hours, 15° wide, centered on
 * the meridians that are multiples of 15°. This is the legal time at sea.
 */
export function getNauticalOffsetHours(longitude: number) {
  const offset = Math.round(wrapLongitude(longitude) / 15);
  return offset === -12 && wrapLongitude(longitude) === 180 ? 12 : offset;
}

/** IANA name of a whole-hour offset, e.g. 8 → "Etc/GMT-8" (signs are inverted). */
function etcTimeZone(offsetHours: number) {
  if (offsetHours === 0) return "Etc/GMT";
  return `Etc/GMT${offsetHours > 0 ? "-" : "+"}${Math.abs(offsetHours)}`;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string) {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Wall-clock fields of `time` in `timeZone`. */
function wallClock(timeZone: string, time: number) {
  const fields: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(time)) {
    if (part.type !== "literal") fields[part.type] = Number(part.value);
  }
  return {
    year: fields.year,
    month: fields.month,
    day: fields.day,
    hour: fields.hour % 24,
    minute: fields.minute,
    second: fields.second,
  };
}

/** UTC offset of `timeZone` at `time`, in minutes (UTC+8 → 480). */
export function getUtcOffsetMinutes(timeZone: string, time: number) {
  const clock = wallClock(timeZone, time);
  const asUtc = Date.UTC(
    clock.year,
    clock.month - 1,
    clock.day,
    clock.hour,
    clock.minute,
    clock.second,
  );
  return Math.round((asUtc - Math.floor(time / 1000) * 1000) / MINUTE_MS);
}

/** "UTC+8", "UTC−3:30", "UTC" */
export function formatUtcOffset(offsetMinutes: number) {
  if (offsetMinutes === 0) return "UTC";
  const sign = offsetMinutes > 0 ? "+" : "\u2212";
  const total = Math.abs(offsetMinutes);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
}

/** "11h 30m", "45m" */
export function formatDuration(minutes: number) {
  const total = Math.round(Math.abs(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}m`;
  return rest ? `${hours}h ${String(rest).padStart(2, "0")}m` : `${hours}h`;
}

/** "16h", "5h 30m", "45m" for a time difference */
function formatHours(minutes: number) {
  const total = Math.round(Math.abs(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

const LOCAL_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?$/;

/**
 * Resolve a time input to Unix milliseconds. A string with a date and time
 * but no offset, like "2026-12-17T23:40", is read as wall-clock time in
 * `timeZone`; anything else is parsed as an absolute moment.
 */
export function resolveTimeInZone(
  time: FlightTimeInput,
  timeZone: string,
): number {
  if (time instanceof Date) return time.getTime();
  if (typeof time === "number") return time;

  const match = LOCAL_TIME_PATTERN.exec(time.trim());
  if (!match) {
    const timestamp = new Date(time).getTime();
    if (Number.isNaN(timestamp)) {
      throw new Error(`Invalid time: "${time}"`);
    }
    return timestamp;
  }

  const [, year, month, day, hour, minute, second] = match.map(Number);
  const milliseconds = match[7] ? Number(match[7].padEnd(3, "0")) : 0;
  const wall = Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute,
    second || 0,
    milliseconds,
  );
  // Two passes settle the offset, including across a DST change.
  let guess = wall - getUtcOffsetMinutes(timeZone, wall) * MINUTE_MS;
  guess = wall - getUtcOffsetMinutes(timeZone, guess) * MINUTE_MS;
  return guess;
}

function wrapLongitude(value: number) {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}

function toVector([longitude, latitude]: Coordinates) {
  const lambda = longitude * DEG;
  const phi = latitude * DEG;
  return [
    Math.cos(phi) * Math.cos(lambda),
    Math.cos(phi) * Math.sin(lambda),
    Math.sin(phi),
  ] as const;
}

function centralAngle(from: Coordinates, to: Coordinates) {
  const a = toVector(from);
  const b = toVector(to);
  const dot = Math.min(
    1,
    Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]),
  );
  return Math.acos(dot);
}

/** Point a `fraction` of the way along the great circle from `from` to `to`. */
function interpolateGreatCircle(
  from: Coordinates,
  to: Coordinates,
  fraction: number,
  angle = centralAngle(from, to),
): Coordinates {
  if (angle < 1e-9) return from;
  const a = toVector(from);
  const b = toVector(to);
  const wa = Math.sin((1 - fraction) * angle) / Math.sin(angle);
  const wb = Math.sin(fraction * angle) / Math.sin(angle);
  const x = wa * a[0] + wb * b[0];
  const y = wa * a[1] + wb * b[1];
  const z = wa * a[2] + wb * b[2];
  return [
    Math.atan2(y, x) / DEG,
    Math.atan2(z, Math.sqrt(x * x + y * y)) / DEG,
  ];
}

/** Sample the great circle with longitudes unwrapped so they never jump by 360°. */
function sampleRoute(from: Coordinates, to: Coordinates, samples: number) {
  const angle = centralAngle(from, to);
  const points: Coordinates[] = [];
  for (let index = 0; index <= samples; index++) {
    const point = interpolateGreatCircle(from, to, index / samples, angle);
    const previous = points[points.length - 1];
    if (previous) {
      let longitude = point[0];
      while (longitude - previous[0] > 180) longitude -= 360;
      while (longitude - previous[0] < -180) longitude += 360;
      point[0] = longitude;
    }
    points.push(point);
  }
  return points;
}

/** Fraction along segment p→q where it crosses segment a→b, or null. */
function segmentIntersection(
  p: Coordinates,
  q: Coordinates,
  a: Coordinates,
  b: Coordinates,
) {
  const rx = q[0] - p[0];
  const ry = q[1] - p[1];
  const sx = b[0] - a[0];
  const sy = b[1] - a[1];
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < 1e-12) return null;
  const t = ((a[0] - p[0]) * sy - (a[1] - p[1]) * sx) / denominator;
  const u = ((a[0] - p[0]) * ry - (a[1] - p[1]) * rx) / denominator;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return t;
}

/** The date line with longitudes unwrapped past 180° (170° to 210°), ready to draw. */
export const DATE_LINE_UNWRAPPED: Coordinates[] = INTERNATIONAL_DATE_LINE.map(
  ([longitude, latitude]) => [
    longitude < 0 ? longitude + 360 : longitude,
    latitude,
  ],
);

export type TimeZoneCrossing = {
  /** "zone" for a time zone boundary, "date-line" for the date line */
  kind: "zone" | "date-line";
  /** Fraction of the route flown, 0 to 1 */
  progress: number;
  /** Minutes after takeoff */
  minutesAfterDeparture: number;
  /** Where the crossing happens, [longitude, latitude] */
  coordinates: Coordinates;
  /** Nautical UTC offset in hours before the crossing */
  fromOffsetHours: number;
  /** Nautical UTC offset in hours after the crossing */
  toOffsetHours: number;
  /**
   * Days the calendar jumps at a date line crossing: -1 flying east (you get
   * a day back), +1 flying west. Always 0 for a time zone boundary.
   */
  dateChange: -1 | 0 | 1;
};

/**
 * Where a great-circle route crosses nautical time zone boundaries (every
 * 15°, at 7.5° + 15°k) and the International Date Line, in flight order.
 */
export function getRouteTimeZoneCrossings(
  from: AirportRef,
  to: AirportRef,
  durationMinutes?: number,
): TimeZoneCrossing[] {
  const fromCoordinates = resolveAirport(from);
  const toCoordinates = resolveAirport(to);
  const angle = centralAngle(fromCoordinates, toCoordinates);
  if (angle < 1e-6) return [];
  const minutes =
    durationMinutes ?? estimateDurationMinutes(fromCoordinates, toCoordinates);
  const points = sampleRoute(fromCoordinates, toCoordinates, ROUTE_SAMPLES);
  const crossings: TimeZoneCrossing[] = [];

  const offsetAt = (progress: number) =>
    getNauticalOffsetHours(
      interpolateGreatCircle(
        fromCoordinates,
        toCoordinates,
        progress,
        angle,
      )[0],
    );

  const push = (
    kind: TimeZoneCrossing["kind"],
    progress: number,
    dateChange: TimeZoneCrossing["dateChange"] = 0,
  ) => {
    const before = interpolateGreatCircle(
      fromCoordinates,
      toCoordinates,
      Math.max(0, progress - 1e-4),
      angle,
    );
    const after = interpolateGreatCircle(
      fromCoordinates,
      toCoordinates,
      Math.min(1, progress + 1e-4),
      angle,
    );
    const coordinates = interpolateGreatCircle(
      fromCoordinates,
      toCoordinates,
      progress,
      angle,
    );
    crossings.push({
      kind,
      progress,
      minutesAfterDeparture: progress * minutes,
      coordinates: [wrapLongitude(coordinates[0]), coordinates[1]],
      fromOffsetHours: getNauticalOffsetHours(before[0]),
      toOffsetHours: getNauticalOffsetHours(after[0]),
      dateChange,
    });
  };

  for (let index = 1; index < points.length; index++) {
    const p = points[index - 1];
    const q = points[index];
    const startProgress = (index - 1) / ROUTE_SAMPLES;
    const step = 1 / ROUTE_SAMPLES;

    // Nautical zones: wherever the offset differs between the ends of a
    // segment, bisect along the great circle to the exact change. This also
    // finds the single jump at a pole, where longitude sweeps 180° at once.
    // The ±12 swap at 180° belongs to the date line, handled below.
    let segmentStart = startProgress;
    const segmentEnd = startProgress + step;
    let offset = offsetAt(segmentStart);
    const endOffset = offsetAt(segmentEnd);
    while (offset !== endOffset) {
      let low = segmentStart;
      let high = segmentEnd;
      for (let iteration = 0; iteration < 40; iteration++) {
        const middle = (low + high) / 2;
        if (offsetAt(middle) === offset) low = middle;
        else high = middle;
      }
      const next = offsetAt(high);
      if (Math.abs(next - offset) !== 24) push("zone", high);
      offset = next;
      segmentStart = high;
    }

    // Date line: test the unwrapped line at each world copy the segment spans.
    for (const shift of [-720, -360, 0, 360]) {
      for (let edge = 1; edge < DATE_LINE_UNWRAPPED.length; edge++) {
        const a = DATE_LINE_UNWRAPPED[edge - 1];
        const b = DATE_LINE_UNWRAPPED[edge];
        const t = segmentIntersection(
          p,
          q,
          [a[0] + shift, a[1]],
          [b[0] + shift, b[1]],
        );
        if (t !== null && t > 0) {
          // The line runs north to south with the "+1 day" side to its
          // right (west), so the cross product tells which way we crossed.
          const side =
            (b[0] - a[0]) * (q[1] - p[1]) - (b[1] - a[1]) * (q[0] - p[0]);
          push("date-line", startProgress + t * step, side < 0 ? 1 : -1);
        }
      }
    }
  }

  crossings.sort((a, b) => a.progress - b.progress);
  // Near a pole, longitude sweeps past many boundaries within one sample;
  // keep only the zone entries where the offset really changes.
  const changed = crossings.filter(
    (crossing) =>
      crossing.kind === "date-line" ||
      crossing.fromOffsetHours !== crossing.toOffsetHours,
  );
  // A crossing that lands on a sample point can be found from both sides.
  return changed.filter(
    (crossing, index) =>
      index === 0 ||
      crossing.kind !== changed[index - 1].kind ||
      crossing.progress - changed[index - 1].progress > 1e-6,
  );
}

function estimateDurationMinutes(from: Coordinates, to: Coordinates) {
  const distanceKm = centralAngle(from, to) * EARTH_RADIUS_KM;
  return Math.round((distanceKm / CRUISE_SPEED_KMH) * 60);
}

export type FlightLocalTime = {
  /** The moment, as a Date */
  time: Date;
  /** IANA time zone used for the local time */
  timeZone: string;
  /** UTC offset at that moment, in minutes */
  offsetMinutes: number;
  /** "UTC+8" */
  offsetLabel: string;
  /** Local calendar date, "2026-12-17" */
  date: string;
  /** Local 24-hour clock time, "23:40" */
  clock: string;
  /** Local hour of the day with fraction, 0 to 24 */
  hour: number;
};

function localTime(time: number, timeZone: string): FlightLocalTime {
  const clock = wallClock(timeZone, time);
  const offsetMinutes = getUtcOffsetMinutes(timeZone, time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    time: new Date(time),
    timeZone,
    offsetMinutes,
    offsetLabel: formatUtcOffset(offsetMinutes),
    date: `${clock.year}-${pad(clock.month)}-${pad(clock.day)}`,
    clock: `${pad(clock.hour)}:${pad(clock.minute)}`,
    hour: clock.hour + clock.minute / 60,
  };
}

export type JetLagTip = {
  /** Stable key for the tip, handy for icons or translations */
  id: "small-shift" | "before" | "on-board" | "arrival" | "light" | "recovery";
  /** Short heading */
  title: string;
  /** One or two sentences of advice */
  text: string;
};

export type FlightTimeline = {
  /** Departure airport's resolved [longitude, latitude] */
  fromCoordinates: Coordinates;
  /** Arrival airport's resolved [longitude, latitude] */
  toCoordinates: Coordinates;
  /** City name for an airport code, or the coordinates */
  fromLabel: string;
  toLabel: string;
  departure: FlightLocalTime;
  arrival: FlightLocalTime;
  /** Time in the air, in minutes */
  durationMinutes: number;
  /** Great-circle distance in km */
  distanceKm: number;
  /**
   * Destination clock minus origin clock, in minutes, both read at the
   * moment of landing: -960 means the destination is 16 hours behind.
   */
  timeDifferenceMinutes: number;
  /** Arrival local date minus departure local date, in days (-1, 0, 1, 2) */
  calendarDayChange: number;
  /**
   * The shift your body clock has to make, folded into ±12 hours: positive
   * means advancing (like flying east), negative means delaying (west).
   */
  bodyClockShiftMinutes: number;
  /** Which way the body clock shifts */
  shiftDirection: "east" | "west" | "none";
  /** Rough days to fully adjust, 0 when the shift is under 3 hours */
  adjustmentDays: number;
  /**
   * The part of the flight that falls in the destination's night (22:00 to
   * 07:00), the best time to sleep on board. Null when there is less than
   * 90 minutes of it.
   */
  sleepWindow: {
    startMinutes: number;
    endMinutes: number;
    startClock: string;
    endClock: string;
  } | null;
  /** Time zone boundaries and date line crossings, in flight order */
  crossings: TimeZoneCrossing[];
  /** Whether the route crosses the International Date Line */
  crossesDateLine: boolean;
  /** Simple, rule-of-thumb advice for the time difference */
  tips: JetLagTip[];
};

export type FlightTimelineOptions = {
  /**
   * Departure time. A Date, Unix milliseconds or an ISO string with an
   * offset is an exact moment; "2026-12-17T23:40" without an offset is read
   * as local time at the departure airport.
   */
  departure: FlightTimeInput;
  /** Time in the air, in minutes. Estimated from distance when omitted. */
  durationMinutes?: number;
  /** IANA time zone of the departure airport, for coordinates or overrides */
  fromTimeZone?: string;
  /** IANA time zone of the arrival airport, for coordinates or overrides */
  toTimeZone?: string;
};

function resolveTimeZone(ref: AirportRef, override: string | undefined) {
  if (override) return override;
  if (typeof ref === "string") {
    const timeZone = getAirportTimeZone(ref);
    if (timeZone) return timeZone;
  }
  const [longitude] = resolveAirport(ref);
  return etcTimeZone(getNauticalOffsetHours(longitude));
}

function airportLabel(ref: AirportRef, coordinates: Coordinates) {
  if (typeof ref === "string") {
    const city = getAirportInfo(ref)?.city;
    // "Sydney (Mascot)" → "Sydney", "Honolulu, Oahu" → "Honolulu"
    return city ? city.replace(/\s*\(.*\)$/, "").split(",")[0] : ref;
  }
  return `${coordinates[1].toFixed(2)}\u00b0, ${coordinates[0].toFixed(2)}\u00b0`;
}

function dayNumber(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

function clockAt(time: number, timeZone: string) {
  return localTime(time, timeZone).clock;
}

/** Destination night (22:00–07:00 local) that overlaps the flight. */
function findSleepWindow(
  departure: number,
  durationMinutes: number,
  timeZone: string,
): FlightTimeline["sleepWindow"] {
  const step = 5;
  let best: { start: number; end: number } | null = null;
  let current: { start: number; end: number } | null = null;
  for (let minute = 0; minute <= durationMinutes; minute += step) {
    const { hour } = localTime(departure + minute * MINUTE_MS, timeZone);
    const night = hour >= 22 || hour < 7;
    if (night) {
      current = current
        ? { start: current.start, end: minute }
        : { start: minute, end: minute };
      if (!best || current.end - current.start > best.end - best.start) {
        best = { ...current };
      }
    } else {
      current = null;
    }
  }
  if (!best) return null;
  const isNight = (minute: number) => {
    const { hour } = localTime(departure + minute * MINUTE_MS, timeZone);
    return hour >= 22 || hour < 7;
  };
  // The true edges lie within one sampling step of the sampled ones.
  let start = best.start;
  while (start > 0 && start > best.start - step && isNight(start - 1)) start--;
  let end = best.end;
  while (
    end + 1 <= durationMinutes &&
    end < best.end + step &&
    isNight(end + 1)
  ) {
    end++;
  }
  // `end` is the last night minute; the window closes at the next minute
  // (the first daytime one), or at landing.
  if (end < durationMinutes) end = Math.min(end + 1, durationMinutes);
  if (end - start < 90) return null;
  return {
    startMinutes: start,
    endMinutes: end,
    startClock: clockAt(departure + start * MINUTE_MS, timeZone),
    endClock: clockAt(departure + end * MINUTE_MS, timeZone),
  };
}

function buildTips(timeline: Omit<FlightTimeline, "tips">): JetLagTip[] {
  const shiftHours = Math.abs(timeline.bodyClockShiftMinutes) / 60;
  const shift = formatHours(timeline.bodyClockShiftMinutes);
  const arrivalHour = timeline.arrival.hour;
  const tips: JetLagTip[] = [];

  if (shiftHours < 3) {
    tips.push({
      id: "small-shift",
      title: "Little to adjust",
      text:
        shiftHours === 0
          ? timeline.timeDifferenceMinutes === 0
            ? "Same clock time at both ends: just plan around the flight itself."
            : "The clock reads the same at both ends, but the date jumps a full day across the date line."
          : `A ${shift} shift is small: switch to local meal and bed times on arrival and you should feel normal within a day.`,
    });
  }

  if (shiftHours >= 3) {
    const east = timeline.shiftDirection === "east";
    tips.push({
      id: "before",
      title: "Before you fly",
      text: east
        ? "For 2–3 nights, go to bed and get up about an hour earlier each day."
        : "For 2–3 nights, go to bed and get up about an hour later each day.",
    });
  }

  if (timeline.sleepWindow) {
    const { startMinutes, endMinutes, startClock, endClock } =
      timeline.sleepWindow;
    const toLanding = endMinutes >= timeline.durationMinutes - 5;
    let from = "takeoff";
    if (startMinutes > 0) {
      from = `${formatDuration(startMinutes)}${toLanding ? " after takeoff" : ""}`;
    }
    const until = toLanding
      ? "landing"
      : `${formatDuration(endMinutes)} after takeoff`;
    tips.push({
      id: "on-board",
      title: "On board",
      text: `Set your watch to ${timeline.toLabel} time. It is night there from ${from} to ${until} (${startClock}–${endClock}), the best stretch to sleep.`,
    });
  } else if (timeline.durationMinutes >= 240) {
    tips.push({
      id: "on-board",
      title: "On board",
      text: `It is mostly daytime in ${timeline.toLabel} during the flight: stay awake with short naps, and drink water rather than alcohol.`,
    });
  }

  let arrival: string;
  if (arrivalHour >= 5 && arrivalHour < 12) {
    arrival =
      "You land in the morning. Get outside in daylight and stay up until at least 21:00; keep any nap under 30 minutes.";
  } else if (arrivalHour >= 12 && arrivalHour < 18) {
    arrival =
      "You land in the afternoon. Stay active, eat dinner at local time and go to bed around 22:00.";
  } else if (arrivalHour < 5) {
    arrival =
      "You land in the middle of the night. Keep the light low and go straight to bed; set an alarm for a normal local wake-up time.";
  } else {
    arrival =
      "You land in the evening. Keep the light low, eat something small and go to bed soon after you arrive.";
  }
  tips.push({ id: "arrival", title: "On arrival", text: arrival });

  if (shiftHours >= 3) {
    tips.push({
      id: "light",
      title: "Use daylight",
      text:
        timeline.shiftDirection === "east"
          ? "For the first days, get bright light in the morning and avoid it late in the evening."
          : "For the first days, get bright light in the late afternoon and evening, and avoid it early in the morning.",
    });
    tips.push({
      id: "recovery",
      title: "Recovery",
      text: `Your body clock has to move ${shift} ${timeline.shiftDirection === "east" ? "earlier" : "later"}; expect about ${timeline.adjustmentDays} day${timeline.adjustmentDays === 1 ? "" : "s"} to fully adjust.`,
    });
  }

  return tips;
}

/**
 * Everything a passenger wants to know about the clock on a flight: local
 * departure and arrival times, the time difference, the calendar day
 * change, the time zones and date line crossed, and jet lag tips.
 */
export function getFlightTimeline(
  from: AirportRef,
  to: AirportRef,
  options: FlightTimelineOptions,
): FlightTimeline {
  const fromCoordinates = resolveAirport(from);
  const toCoordinates = resolveAirport(to);
  const fromTimeZone = resolveTimeZone(from, options.fromTimeZone);
  const toTimeZone = resolveTimeZone(to, options.toTimeZone);
  const durationMinutes =
    options.durationMinutes ??
    estimateDurationMinutes(fromCoordinates, toCoordinates);

  const departureTime = resolveTimeInZone(options.departure, fromTimeZone);
  const arrivalTime = departureTime + durationMinutes * MINUTE_MS;
  const departure = localTime(departureTime, fromTimeZone);
  const arrival = localTime(arrivalTime, toTimeZone);

  // Compare both clocks at the same instant (landing), so a DST change
  // during the flight is not mistaken for a difference between the cities.
  const timeDifferenceMinutes =
    arrival.offsetMinutes - getUtcOffsetMinutes(fromTimeZone, arrivalTime);
  // Fold into (-12h, +12h]: a 16-hour delay is an 8-hour advance for the body.
  let bodyClockShiftMinutes = timeDifferenceMinutes;
  while (bodyClockShiftMinutes > 720) bodyClockShiftMinutes -= 1440;
  while (bodyClockShiftMinutes <= -720) bodyClockShiftMinutes += 1440;
  const shiftHours = Math.abs(bodyClockShiftMinutes) / 60;
  const shiftDirection: FlightTimeline["shiftDirection"] =
    bodyClockShiftMinutes > 0
      ? "east"
      : bodyClockShiftMinutes < 0
        ? "west"
        : "none";
  // Rule of thumb: about a day per hour going east, per 1.5 hours going west.
  const adjustmentDays =
    shiftHours < 3
      ? 0
      : Math.max(
          1,
          Math.round(shiftDirection === "east" ? shiftHours : shiftHours / 1.5),
        );

  const crossings = getRouteTimeZoneCrossings(from, to, durationMinutes);
  const base: Omit<FlightTimeline, "tips"> = {
    fromCoordinates,
    toCoordinates,
    fromLabel: airportLabel(from, fromCoordinates),
    toLabel: airportLabel(to, toCoordinates),
    departure,
    arrival,
    durationMinutes,
    distanceKm: centralAngle(fromCoordinates, toCoordinates) * EARTH_RADIUS_KM,
    timeDifferenceMinutes,
    calendarDayChange: dayNumber(arrival.date) - dayNumber(departure.date),
    bodyClockShiftMinutes,
    shiftDirection,
    adjustmentDays,
    sleepWindow: findSleepWindow(departureTime, durationMinutes, toTimeZone),
    crossings,
    crossesDateLine: crossings.some(
      (crossing) => crossing.kind === "date-line",
    ),
  };
  return { ...base, tips: buildTips(base) };
}

/** "Los Angeles is 16h behind Taipei" */
export function describeTimeDifference(timeline: FlightTimeline) {
  const { timeDifferenceMinutes, fromLabel, toLabel } = timeline;
  if (timeDifferenceMinutes === 0) {
    return `${toLabel} is on the same time as ${fromLabel}`;
  }
  return `${toLabel} is ${formatHours(timeDifferenceMinutes)} ${timeDifferenceMinutes > 0 ? "ahead of" : "behind"} ${fromLabel}`;
}
