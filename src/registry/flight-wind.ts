/**
 * Winds aloft along a flight: sample the great-circle route, fetch the
 * jet-stream-level wind (250 hPa, about FL340) at each sample from
 * Open-Meteo's public GFS feed, and split it into the tailwind / headwind and
 * crosswind components relative to the aircraft's heading. No dependencies
 * and no API key, so it runs in the browser and on the server alike.
 */

type Coordinates = [number, number];

const DEG = Math.PI / 180;
const EARTH_RADIUS_KM = 6371;
const KM_PER_NM = 1.852;

/** Pressure levels Open-Meteo serves that sit at typical jet cruise altitudes. */
export type WindPressureLevel = 200 | 250 | 300;

/** Cruise true airspeed, in knots, used when none is given (about Mach 0.83). */
export const DEFAULT_CRUISE_TAS_KNOTS = 480;

export type RouteSample = {
  /** [longitude, latitude] of the sample */
  coordinates: Coordinates;
  /** Fraction of the route covered at the sample, from 0 to 1 */
  progress: number;
  /** Initial great-circle course at the sample, in degrees (0 = north) */
  heading: number;
};

export type WindSample = {
  /** Wind speed, in knots */
  speed: number;
  /** Meteorological direction the wind blows FROM, in degrees (0 = north) */
  direction: number;
};

export type RouteWindSample = RouteSample &
  WindSample & {
    /** Wind along the heading, in knots: positive is a tailwind, negative a headwind */
    alongTrack: number;
    /** Wind across the heading, in knots: positive pushes the aircraft to the right */
    crossTrack: number;
  };

export type RouteWindSummary = {
  samples: RouteWindSample[];
  /** Great-circle distance, in nautical miles */
  distanceNm: number;
  /** Mean along-track wind, in knots: positive is a net tailwind */
  meanAlongTrack: number;
  /** Mean absolute cross-track wind, in knots */
  meanCrossTrack: number;
  /** True airspeed the times assume, in knots */
  cruiseTas: number;
  /** Cruise time in still air, in minutes */
  stillAirMinutes: number;
  /** Cruise time with this wind, in minutes */
  windMinutes: number;
};

export type RouteWindComparison = {
  outbound: RouteWindSummary;
  inbound: RouteWindSummary;
  /** inbound.windMinutes - outbound.windMinutes: positive means the return takes longer */
  differenceMinutes: number;
};

function wrapDegrees(value: number) {
  return ((value % 360) + 360) % 360;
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

function fromVector([x, y, z]: readonly [number, number, number]): Coordinates {
  return [
    Math.atan2(y, x) / DEG,
    Math.atan2(z, Math.sqrt(x * x + y * y)) / DEG,
  ];
}

/** Angular distance between two points, in radians. */
function centralAngle(a: Coordinates, b: Coordinates) {
  const [ax, ay, az] = toVector(a);
  const [bx, by, bz] = toVector(b);
  const cross = Math.hypot(
    ay * bz - az * by,
    az * bx - ax * bz,
    ax * by - ay * bx,
  );
  return Math.atan2(cross, ax * bx + ay * by + az * bz);
}

/** Initial great-circle course from `a` toward `b`, in degrees (0 = north). */
export function initialCourse(a: Coordinates, b: Coordinates): number {
  const phi1 = a[1] * DEG;
  const phi2 = b[1] * DEG;
  const deltaLambda = (b[0] - a[0]) * DEG;
  const course = Math.atan2(
    Math.sin(deltaLambda) * Math.cos(phi2),
    Math.cos(phi1) * Math.sin(phi2) -
      Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda),
  );
  return wrapDegrees(course / DEG);
}

/** Great-circle distance between two [lng, lat] points, in nautical miles. */
export function greatCircleDistanceNm(a: Coordinates, b: Coordinates) {
  return (centralAngle(a, b) * EARTH_RADIUS_KM) / KM_PER_NM;
}

/**
 * `count` points spaced evenly along the great circle from `from` to `to`,
 * placed at the middle of equal-length legs so that a plain mean of the
 * samples is a distance-weighted average of the route. Each carries the
 * course flown there.
 */
export function sampleGreatCircle(
  from: Coordinates,
  to: Coordinates,
  count = 10,
): RouteSample[] {
  const omega = centralAngle(from, to);
  const a = toVector(from);
  const b = toVector(to);
  const samples: RouteSample[] = [];
  for (let index = 0; index < count; index += 1) {
    const progress = (index + 0.5) / count;
    let coordinates: Coordinates;
    if (omega < 1e-9) {
      coordinates = from;
    } else {
      const sinOmega = Math.sin(omega);
      const wa = Math.sin((1 - progress) * omega) / sinOmega;
      const wb = Math.sin(progress * omega) / sinOmega;
      coordinates = fromVector([
        wa * a[0] + wb * b[0],
        wa * a[1] + wb * b[1],
        wa * a[2] + wb * b[2],
      ]);
    }
    samples.push({
      coordinates,
      progress,
      heading: initialCourse(coordinates, to),
    });
  }
  return samples;
}

/**
 * Split a wind into components relative to a heading. Meteorological
 * direction is where the wind comes FROM, so it blows toward direction + 180.
 */
export function windComponents(wind: WindSample, heading: number) {
  const relative = (wind.direction + 180 - heading) * DEG;
  return {
    alongTrack: wind.speed * Math.cos(relative),
    crossTrack: wind.speed * Math.sin(relative),
  };
}

export type FetchWindsAloftOptions = {
  /** Pressure level to read. Default 250 hPa, the core of the jet stream. */
  pressureLevel?: WindPressureLevel;
  /** Moment to read the forecast for. Default now; must fall within the forecast window. */
  time?: Date;
  /** Override the endpoint, for a proxy or a self-hosted Open-Meteo. */
  endpoint?: string;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
};

/**
 * Replies already fetched, by URL. Open-Meteo counts every point against a
 * per-minute and per-day quota, so a remount or a second component asking for
 * the same hour reuses the reply instead of spending it again.
 */
const responseCache = new Map<string, Promise<unknown>>();
const RESPONSE_CACHE_SIZE = 24;

async function fetchJson(
  url: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
) {
  const response = await fetcher(url, { signal });
  if (!response.ok) {
    throw new Error(
      `Open-Meteo request failed: ${response.status} ${await response.text()}`,
    );
  }
  return response.json() as Promise<unknown>;
}

function requestOpenMeteo(
  url: string,
  fetcher: typeof fetch | undefined,
  signal: AbortSignal | undefined,
): Promise<unknown> {
  // A custom fetcher may answer differently, so it bypasses the cache.
  if (fetcher) return fetchJson(url, fetcher, signal);
  let request = responseCache.get(url);
  if (!request) {
    request = fetchJson(url, fetch);
    request.catch(() => responseCache.delete(url));
    responseCache.set(url, request);
    if (responseCache.size > RESPONSE_CACHE_SIZE) {
      responseCache.delete(responseCache.keys().next().value as string);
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

type OpenMeteoHourly = {
  hourly: { time: string[] } & Record<string, (number | null)[] | string[]>;
};

/**
 * Wind at a pressure level for each point, from Open-Meteo's GFS forecast
 * (public, no API key, CORS enabled). One request covers every point.
 */
export async function fetchWindsAloft(
  points: readonly Coordinates[],
  {
    pressureLevel = 250,
    time = new Date(),
    endpoint = "https://api.open-meteo.com/v1/gfs",
    signal,
    fetcher,
  }: FetchWindsAloftOptions = {},
): Promise<WindSample[]> {
  if (points.length === 0) return [];
  const speedKey = `wind_speed_${pressureLevel}hPa`;
  const directionKey = `wind_direction_${pressureLevel}hPa`;
  const params = new URLSearchParams({
    latitude: points.map(([, lat]) => lat.toFixed(3)).join(","),
    longitude: points.map(([lng]) => lng.toFixed(3)).join(","),
    hourly: `${speedKey},${directionKey}`,
    wind_speed_unit: "kn",
    timezone: "GMT",
    timeformat: "unixtime",
  });
  // Ask for just the hour that holds `time`, so a big grid stays a small reply.
  const hour = new Date(Math.round(time.getTime() / 3_600_000) * 3_600_000)
    .toISOString()
    .slice(0, 13);
  params.set("start_hour", `${hour}:00`);
  params.set("end_hour", `${hour}:00`);
  const body = (await requestOpenMeteo(
    `${endpoint}?${params}`,
    fetcher,
    signal,
  )) as OpenMeteoHourly | OpenMeteoHourly[];
  // A single location comes back as an object, several as an array.
  const locations = Array.isArray(body) ? body : [body];
  const target = time.getTime() / 1000;

  return locations.map((location, index) => {
    const times = location.hourly.time as unknown as number[];
    let nearest = 0;
    for (let i = 1; i < times.length; i += 1) {
      if (Math.abs(times[i] - target) < Math.abs(times[nearest] - target))
        nearest = i;
    }
    const speed = (location.hourly[speedKey] as (number | null)[])[nearest];
    const direction = (location.hourly[directionKey] as (number | null)[])[
      nearest
    ];
    if (speed == null || direction == null) {
      throw new Error(
        `No ${pressureLevel} hPa wind for point ${index} at ${time.toISOString()}`,
      );
    }
    return { speed, direction };
  });
}

/** Combine route samples with their winds into along-track averages and times. */
export function summarizeRouteWind(
  route: readonly RouteSample[],
  winds: readonly WindSample[],
  distanceNm: number,
  cruiseTas = DEFAULT_CRUISE_TAS_KNOTS,
): RouteWindSummary {
  const samples = route.map((sample, index) => ({
    ...sample,
    ...winds[index],
    ...windComponents(winds[index], sample.heading),
  }));
  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const meanAlongTrack = mean(samples.map((sample) => sample.alongTrack));
  const meanCrossTrack = mean(
    samples.map((sample) => Math.abs(sample.crossTrack)),
  );
  // Time over each leg at its own ground speed, rather than distance over the
  // mean ground speed, so a strong headwind on one leg weighs as it should.
  const legNm = distanceNm / Math.max(1, samples.length);
  const windMinutes =
    samples.reduce(
      (sum, sample) => sum + legNm / Math.max(1, cruiseTas + sample.alongTrack),
      0,
    ) * 60;
  return {
    samples,
    distanceNm,
    meanAlongTrack,
    meanCrossTrack,
    cruiseTas,
    stillAirMinutes: (distanceNm / cruiseTas) * 60,
    windMinutes,
  };
}

export type CompareRouteWindsOptions = FetchWindsAloftOptions & {
  /** Samples along the route. Default 10. */
  samples?: number;
  /** Cruise true airspeed, in knots. Default 480. */
  cruiseTas?: number;
};

/**
 * Fetch the winds aloft along `from` → `to` and compare the outbound and
 * return legs, both flown through the same forecast hour. The times are the
 * cruise portion over the great circle only: no climb, descent, routing or
 * jet-stream-seeking tracks, so read the difference as a trend, not a schedule.
 */
export async function compareRouteWinds(
  from: Coordinates,
  to: Coordinates,
  {
    samples = 10,
    cruiseTas = DEFAULT_CRUISE_TAS_KNOTS,
    ...fetchOptions
  }: CompareRouteWindsOptions = {},
): Promise<RouteWindComparison> {
  const distanceNm = greatCircleDistanceNm(from, to);
  const outboundRoute = sampleGreatCircle(from, to, samples);
  const winds = await fetchWindsAloft(
    outboundRoute.map((sample) => sample.coordinates),
    fetchOptions,
  );
  // The return leg flies the same points in reverse, heading the other way.
  const inboundRoute = outboundRoute
    .map((sample) => ({
      coordinates: sample.coordinates,
      progress: 1 - sample.progress,
      heading: initialCourse(sample.coordinates, from),
    }))
    .reverse();
  const inboundWinds = [...winds].reverse();
  const outbound = summarizeRouteWind(
    outboundRoute,
    winds,
    distanceNm,
    cruiseTas,
  );
  const inbound = summarizeRouteWind(
    inboundRoute,
    inboundWinds,
    distanceNm,
    cruiseTas,
  );
  return {
    outbound,
    inbound,
    differenceMinutes: inbound.windMinutes - outbound.windMinutes,
  };
}

/** [west, south, east, north] in degrees. `east` may exceed 180 to cross the antimeridian. */
export type WindFieldBounds = [number, number, number, number];

/**
 * Wind on a regular longitude/latitude grid. Rows run north to south and
 * columns west to east; `u` and `v` are the eastward and northward components
 * in knots, indexed `row * columns + column`.
 */
export type WindField = {
  bounds: WindFieldBounds;
  /** Grid spacing, in degrees */
  step: number;
  columns: number;
  rows: number;
  u: Float32Array;
  v: Float32Array;
  speed: Float32Array;
  /** Highest wind speed on the grid, in knots */
  maxSpeed: number;
  pressureLevel: WindPressureLevel;
  /** The moment the field was requested for */
  time: Date;
};

export type FetchWindFieldOptions = FetchWindsAloftOptions & {
  /**
   * Grid spacing in degrees. Default: the finest multiple of 0.5° that keeps
   * the grid at about 300 points. Open-Meteo counts each point as one call
   * against its free daily quota, so keep grids coarse.
   */
  step?: number;
};

/** Points sent in one Open-Meteo request, to keep the URL a safe length. */
const WIND_FIELD_BATCH = 400;
const WIND_FIELD_TARGET_POINTS = 300;

function normalizeLongitude(longitude: number) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

/** Grid spacing that keeps `bounds` at about `target` points. */
export function windFieldStep(
  [west, south, east, north]: WindFieldBounds,
  target = WIND_FIELD_TARGET_POINTS,
) {
  const area = Math.max(1, (east - west) * (north - south));
  return Math.max(1, Math.ceil(Math.sqrt(area / target) * 2) / 2);
}

/** Eastward and northward components, in knots, of a meteorological wind. */
export function windVector({ speed, direction }: WindSample) {
  // The wind blows toward direction + 180.
  return {
    u: -speed * Math.sin(direction * DEG),
    v: -speed * Math.cos(direction * DEG),
  };
}

/**
 * Fetch the wind at a pressure level on a grid covering `bounds`, from the
 * same Open-Meteo GFS feed as `fetchWindsAloft`. Latitudes are clamped to
 * ±85°, where a Mercator map ends.
 */
export async function fetchWindField(
  bounds: WindFieldBounds,
  { step: stepOption, ...options }: FetchWindFieldOptions = {},
): Promise<WindField> {
  const [west, rawSouth, rawEast, rawNorth] = bounds;
  const south = Math.max(-85, rawSouth);
  const north = Math.min(85, rawNorth);
  const east = rawEast <= west ? rawEast + 360 : rawEast;
  const step = stepOption ?? windFieldStep([west, south, east, north]);
  const columns = Math.max(2, Math.round((east - west) / step) + 1);
  const rows = Math.max(2, Math.round((north - south) / step) + 1);
  const resolvedEast = west + (columns - 1) * step;
  const resolvedSouth = north - (rows - 1) * step;

  const points: Coordinates[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      points.push([
        normalizeLongitude(west + column * step),
        Math.max(-90, north - row * step),
      ]);
    }
  }

  const winds: WindSample[] = [];
  for (let start = 0; start < points.length; start += WIND_FIELD_BATCH) {
    const batch = await fetchWindsAloft(
      points.slice(start, start + WIND_FIELD_BATCH),
      options,
    );
    winds.push(...batch);
  }

  const u = new Float32Array(winds.length);
  const v = new Float32Array(winds.length);
  const speed = new Float32Array(winds.length);
  let maxSpeed = 0;
  winds.forEach((wind, index) => {
    const vector = windVector(wind);
    u[index] = vector.u;
    v[index] = vector.v;
    speed[index] = wind.speed;
    maxSpeed = Math.max(maxSpeed, wind.speed);
  });

  return {
    bounds: [west, resolvedSouth, resolvedEast, north],
    step,
    columns,
    rows,
    u,
    v,
    speed,
    maxSpeed,
    pressureLevel: options.pressureLevel ?? 250,
    time: options.time ?? new Date(),
  };
}

/**
 * The wind at a point inside a field, interpolated between the four nearest
 * grid points. Longitudes are matched modulo 360. Returns null outside the
 * field.
 */
export function sampleWindField(
  field: WindField,
  longitude: number,
  latitude: number,
): { u: number; v: number; speed: number } | null {
  const [west, south, east, north] = field.bounds;
  if (latitude < south || latitude > north) return null;
  let lng = longitude;
  while (lng < west) lng += 360;
  while (lng - 360 >= west) lng -= 360;
  if (lng > east) return null;

  const x = (lng - west) / field.step;
  const y = (north - latitude) / field.step;
  const column = Math.min(field.columns - 2, Math.floor(x));
  const row = Math.min(field.rows - 2, Math.floor(y));
  const fx = x - column;
  const fy = y - row;
  const index = row * field.columns + column;
  const below = index + field.columns;
  const mix = (values: Float32Array) =>
    (values[index] * (1 - fx) + values[index + 1] * fx) * (1 - fy) +
    (values[below] * (1 - fx) + values[below + 1] * fx) * fy;
  const u = mix(field.u);
  const v = mix(field.v);
  return { u, v, speed: Math.hypot(u, v) };
}
