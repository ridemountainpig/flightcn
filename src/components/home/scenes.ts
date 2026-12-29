import type { FlightRouteData, WindFieldBounds } from "@/registry/flight";
import { getSubsolarPoint } from "@/registry/flight-sun";

import { wrapLng, zoomForRadius, type Shot } from "./camera";
import { clock, DAY, type LngLat } from "./clock";

export type SceneId =
  | "hero"
  | "code"
  | "night"
  | "wind"
  | "etops"
  | "ride"
  | "orbit"
  | "start";

/** Routes on every side of the globe, so there is always one in view. */
export const NETWORK: readonly FlightRouteData[] = [
  { from: "TPE", to: "LHR" },
  { from: "SIN", to: "SYD" },
  { from: "HND", to: "LAX" },
  { from: "ICN", to: "JFK" },
  { from: "SIN", to: "DXB" },
  { from: "TPE", to: "SIN" },
  { from: "DXB", to: "CDG" },
  { from: "LHR", to: "JFK" },
  { from: "JFK", to: "GRU" },
  { from: "LAX", to: "SYD" },
];

/** Planes besides the TPE → SFO flight, each on its own clock. */
export const TRAFFIC = [
  { from: "LHR", to: "JFK", duration: 22000 },
  { from: "SIN", to: "DXB", duration: 26000 },
  { from: "LAX", to: "SYD", duration: 30000 },
  { from: "TPE", to: "LHR", duration: 34000 },
] as const;

export type NightFlight = {
  id: string;
  name: string;
  from: string;
  to: string;
  /** Departure, in minutes after midnight UTC. */
  departs: number;
  minutes: number;
  /** Where its first showing rests: in the dark, with sunrise ahead. */
  rest: number;
  center: LngLat;
};

export const NIGHT_FLIGHTS: readonly NightFlight[] = [
  {
    id: "lhr-sin",
    name: "London to Singapore",
    from: "LHR",
    to: "SIN",
    departs: 21 * 60 + 10,
    minutes: 770,
    rest: 0.38,
    center: [58, 32],
  },
  {
    id: "jfk-lhr",
    name: "New York to London",
    from: "JFK",
    to: "LHR",
    departs: 23 * 60 + 30,
    minutes: 410,
    rest: 0.55,
    center: [-38, 44],
  },
  {
    id: "tpe-lax",
    name: "Taipei to Los Angeles",
    from: "TPE",
    to: "LAX",
    departs: 15 * 60 + 40,
    minutes: 690,
    rest: 0.42,
    center: [178, 38],
  },
];

/** The flight's departure on the day the clock shows. */
export function departureOf(flight: NightFlight, near: number) {
  return Math.floor(near / DAY) * DAY + flight.departs * 60_000;
}

/** Where the daily flight is at `time`; parked at either end between trips. */
export function progressAt(flight: NightFlight, time: number) {
  const since = (time - flight.departs * 60_000) % DAY;
  const elapsed = (since < 0 ? since + DAY : since) / 60_000;
  if (elapsed <= flight.minutes) return elapsed / flight.minutes;
  return elapsed < (flight.minutes + 1440) / 2 ? 1 : 0;
}

export type WindRoute = {
  id: string;
  name: string;
  /** Flown with the wind behind; the way back is the slower one. */
  from: string;
  to: string;
  back: string;
  bounds: WindFieldBounds;
  center: LngLat;
};

export const WIND_ROUTES: readonly WindRoute[] = [
  {
    id: "pacific",
    name: "North Pacific",
    from: "TPE",
    to: "SFO",
    back: "San Francisco to Taipei",
    bounds: [110, 8, 240, 66],
    center: [178, 36],
  },
  {
    id: "atlantic",
    name: "North Atlantic",
    from: "JFK",
    to: "LHR",
    back: "London to New York",
    bounds: [-100, 12, 30, 70],
    center: [-37, 42],
  },
];

export type EtopsRoute = {
  id: string;
  name: string;
  from: string;
  to: string;
  center: LngLat;
};

export const ETOPS_ROUTES: readonly EtopsRoute[] = [
  {
    id: "syd-scl",
    name: "Sydney to Santiago",
    from: "SYD",
    to: "SCL",
    center: [-154, -50],
  },
  {
    id: "tpe-sfo",
    name: "Taipei to San Francisco",
    from: "TPE",
    to: "SFO",
    center: [176, 40],
  },
  {
    id: "jnb-per",
    name: "Johannesburg to Perth",
    from: "JNB",
    to: "PER",
    center: [73, -36],
  },
];

export const ETOPS_LIMITS = [60, 120, 180, 330] as const;

export type RideFlight = {
  id: string;
  name: string;
  from: string;
  to: string;
  km: number;
  start: number;
};

export const RIDES: readonly RideFlight[] = [
  {
    id: "tpe-sfo",
    name: "Taipei to San Francisco",
    from: "TPE",
    to: "SFO",
    km: 10391,
    start: 0.12,
  },
  {
    id: "tpe-lhr",
    name: "Taipei to London",
    from: "TPE",
    to: "LHR",
    km: 9783,
    start: 0.86,
  },
  {
    id: "lhr-jfk",
    name: "London to New York",
    from: "LHR",
    to: "JFK",
    km: 5540,
    start: 0.8,
  },
  {
    id: "sin-syd",
    name: "Singapore to Sydney",
    from: "SIN",
    to: "SYD",
    km: 6293,
    start: 0.08,
  },
];

/** Places to jump to while exploring. */
export const PLACES: readonly { name: string; center: LngLat; zoom: number }[] =
  [
    { name: "Taiwan", center: [121, 23.7], zoom: 5.4 },
    { name: "Japan", center: [137.5, 36], zoom: 4.6 },
    { name: "Europe", center: [8, 49], zoom: 3.9 },
    { name: "Gulf", center: [52, 26], zoom: 4.6 },
    { name: "US East", center: [-77, 39], zoom: 4.6 },
    { name: "Australia", center: [147, -33], zoom: 4.2 },
  ];

export type LayerId =
  | "routes"
  | "night"
  | "lights"
  | "wind"
  | "etops"
  | "orbit";
export type Layers = Record<LayerId, boolean>;

/** The layers of the code panel, in the order they stack on the map. */
export const LAYERS: readonly {
  id: LayerId;
  name: string;
  tag: string;
  /** Props shown on the switch's line. */
  brief: string;
  source: string;
}[] = [
  {
    id: "night",
    name: "Day and night",
    tag: "DayNightTerminator",
    brief: "",
    source: "<DayNightTerminator />",
  },
  {
    id: "lights",
    name: "City lights",
    tag: "NightLightsLayer",
    brief: "",
    source: "<NightLightsLayer />",
  },
  {
    id: "wind",
    name: "Jet stream",
    tag: "JetStreamLayer",
    brief: "",
    source: "<JetStreamLayer />",
  },
  {
    id: "etops",
    name: "ETOPS",
    tag: "EtopsLayer",
    brief: "etopsMinutes={120}",
    source: '<EtopsLayer etopsMinutes={120} from="TPE" to="SFO" />',
  },
  {
    id: "routes",
    name: "Routes",
    tag: "FlightRoutes",
    brief: "routes={routes}",
    source: "<FlightRoutes routes={routes} showAirports />",
  },
  {
    id: "orbit",
    name: "Satellite",
    tag: "SatelliteOrbit",
    brief: 'name="ISS"',
    source:
      '<SatelliteOrbit name="ISS" inclination={51.6} showLabel animate />',
  },
];

export const DEFAULT_LAYERS: Layers = {
  night: true,
  lights: true,
  wind: false,
  etops: false,
  routes: true,
  orbit: false,
};

export const isWide = () => window.innerWidth >= 900;

/** Regions with bright city lights, as [longitude, weight]. */
const LIT_REGIONS: readonly [number, number][] = [
  [-85, 1.2],
  [-50, 0.5],
  [8, 1.3],
  [35, 0.8],
  [78, 1.2],
  [118, 1.3],
  [138, 0.8],
];

/** Faces dusk or dawn, whichever has more lit cities on its night side. */
function twilightCenter(): LngLat {
  const sun = getSubsolarPoint(clock.time).longitude;
  const score = (center: number, night: 1 | -1) =>
    LIT_REGIONS.reduce((sum, [lng, weight]) => {
      const fromCenter = wrapLng(lng - center) * night;
      return fromCenter > -20 && fromCenter < 55 ? sum + weight : sum;
    }, 0);
  const dusk = wrapLng(sun + 90);
  const dawn = wrapLng(sun - 90);
  return [score(dusk, 1) >= score(dawn, -1) ? dusk : dawn, 24];
}

function globeShot(
  center: LngLat,
  radius: number,
  shift: [number, number],
): Shot {
  return {
    center,
    zoom: zoomForRadius(radius, center[1]),
    pitch: 0,
    bearing: 0,
    shift,
  };
}

/** The whole globe in the middle of the screen, for Explore. */
export function exploreShot(center: LngLat): Shot {
  const { innerWidth: w, innerHeight: h } = window;
  return globeShot(center, Math.min(w * 0.46, h * 0.38), [0, 0]);
}

/**
 * Where the camera stands for a section. On wide screens the globe sits right
 * of the copy; on phones it takes the room above it.
 */
export function shotFor(scene: SceneId, focus: LngLat | null, here: LngLat) {
  const { innerWidth: w, innerHeight: h } = window;
  const wide = isWide();
  const side = (center: LngLat, size = 0.44) =>
    wide
      ? globeShot(center, Math.min(h * size, w * 0.29), [w * 0.215, -h * 0.02])
      : globeShot(center, Math.min(w * 0.44, h * 0.21), [0, -h * 0.21]);

  switch (scene) {
    case "hero":
      return wide
        ? globeShot(twilightCenter(), Math.min(h * 0.62, w * 0.38), [
            w * 0.235,
            h * 0.09,
          ])
        : globeShot(twilightCenter(), Math.min(w * 0.66, h * 0.34), [
            w * 0.12,
            -h * 0.15,
          ]);
    case "code": {
      if (wide) return side([168, 28], 0.43);
      // The globe takes the room between the header and the code.
      const top = 70;
      const bottom = h - 625;
      return globeShot(
        [150, 28],
        Math.max(56, Math.min(w * 0.4, (bottom - top) / 2)),
        [0, (top + bottom) / 2 - h / 2],
      );
    }
    case "ride":
      return side([150, 24], 0.46);
    case "orbit":
      return side([wrapLng(here[0]), 16], 0.34);
    case "start": {
      const radius = Math.max(w * 0.62, h * 0.6);
      return globeShot([121, 14], radius, [0, h * 0.3 + radius]);
    }
    default:
      return side(focus ?? here, 0.46);
  }
}
