/**
 * Airspace avoidance helpers: the shortest route between two points that
 * stays out of closed airspace, and how much longer it is than the great
 * circle.
 *
 * The Earth is a sphere (R = 6371 km). Closed airspace is a set of polygons
 * whose edges are treated as great-circle arcs; holes are ignored. The
 * detour is the shortest path through a visibility graph of the polygons'
 * outward corners, each moved `marginKm` outward from the border vertex, so it bends
 * only where it has to. Times and fuel use a constant cruise speed and burn
 * rate in still air: treat the result as a visual approximation, not flight
 * planning.
 *
 * Pure functions with no dependencies beyond flightcn's own great-circle
 * helpers, so they run on the server, in a worker or in tests as well as in
 * the browser.
 */

import { greatCircleDistanceKm, sampleGreatCircle } from "./flight-etops";

type Coordinates = [number, number];

const EARTH_RADIUS_KM = 6371;
const KM_PER_NAUTICAL_MILE = 1.852;
/** kg of CO₂ per kg of jet fuel burned (ICAO). */
const CO2_PER_KG_FUEL = 3.16;

/** Cruise speed used when none is given, in knots (about Mach 0.84). */
export const AIRSPACE_DEFAULT_CRUISE_KNOTS = 480;
/**
 * Fuel burn used when none is given, in kg per hour: roughly a 787-9 or
 * A350-900 in cruise.
 */
export const AIRSPACE_DEFAULT_FUEL_BURN_KG_PER_HOUR = 6000;
/**
 * How far each corner of the detour is moved outward from its border vertex, in km
 * (12 NM ≈ 22 km). Legs between corners only avoid crossing the border.
 */
export const AIRSPACE_DEFAULT_MARGIN_KM = 25;

/** A Polygon or MultiPolygon geometry, as in GeoJSON. Longitudes may run past ±180°. */
export type AirspaceGeometry =
  | { type: "Polygon"; coordinates: Coordinates[][] }
  | { type: "MultiPolygon"; coordinates: Coordinates[][][] };

/** A closed area of airspace. */
export type AirspaceZone = {
  /** Stable identifier, e.g. "russia" */
  id: string;
  /** Display name, e.g. "Russia" */
  name: string;
  geometry: AirspaceGeometry;
  /** Where to put the zone's label, [longitude, latitude]. Defaults to its largest ring's centre. */
  labelPoint?: Coordinates;
  /** Why the airspace is closed, for tooltips and legends */
  note?: string;
};

type GeoJsonPolygonFeature = {
  type: "Feature";
  id?: string | number;
  properties?: Record<string, unknown> | null;
  geometry: AirspaceGeometry;
};

/**
 * A closed area: the id of a built-in zone ("russia", "ukraine", "belarus",
 * "north-korea", "iran"), an `AirspaceZone`, a GeoJSON Polygon or
 * MultiPolygon, or a GeoJSON Feature or FeatureCollection of them.
 */
export type AirspaceZoneInput =
  | AirspaceZoneId
  | AirspaceZone
  | AirspaceGeometry
  | GeoJsonPolygonFeature
  | { type: "FeatureCollection"; features: readonly GeoJsonPolygonFeature[] };

/** Ids of the built-in zones in `AIRSPACE_ZONES`. */
export type AirspaceZoneId =
  | "russia"
  | "ukraine"
  | "belarus"
  | "north-korea"
  | "iran";

/**
 * Sample closed airspace for demos, simplified from Natural Earth country
 * borders (public domain, 1:110m) with Crimea drawn as part of the Russia
 * zone, as in that dataset. Real closures follow flight information regions,
 * change often and differ by airline nationality: pass your own polygons for
 * anything that matters.
 */
export const AIRSPACE_ZONES: Readonly<Record<AirspaceZoneId, AirspaceZone>> = {
  russia: {
    id: "russia",
    name: "Russia",
    labelPoint: [100, 62],
    note: "Closed to airlines from the EU, UK, US and Canada since 2022, and avoided by many others.",
    geometry: {
      type: "MultiPolygon",
      // prettier-ignore
      coordinates: [
        [
          [[49.1, 46.4], [48.06, 47.74], [46.47, 48.39], [47.55, 50.45],
           [48.58, 49.87], [48.7, 50.61], [50.77, 51.69], [55.72, 50.62],
           [61.34, 50.8], [61.59, 51.27], [59.97, 51.96], [61.7, 52.98],
           [60.98, 53.66], [61.44, 54.01], [69.07, 55.39], [70.87, 55.17],
           [71.18, 54.13], [73.51, 54.04], [73.43, 53.49], [76.89, 54.49],
           [76.53, 54.18], [80.04, 50.86], [80.57, 51.39], [81.95, 50.81],
           [83.38, 51.07], [87.36, 49.21], [92.23, 50.8], [97.26, 49.73],
           [98.23, 50.42], [97.83, 51.01], [98.86, 52.05], [102.07, 51.26],
           [102.26, 50.51], [103.68, 50.09], [106.89, 50.27], [108.48, 49.28],
           [110.66, 49.13], [114.36, 50.25], [117.88, 49.51], [119.29, 50.14],
           [120.74, 51.96], [120.18, 52.75], [123.57, 53.46], [125.95, 52.79],
           [127.66, 49.76], [129.4, 49.44], [130.99, 47.79], [135.03, 48.48],
           [133.1, 45.14], [131.03, 44.97], [130.78, 42.22], [132.28, 43.28],
           [133.54, 42.81], [134.87, 43.4], [140.06, 48.45], [140.6, 51.24],
           [141.38, 52.24], [141.35, 53.09], [139.9, 54.19], [138.16, 53.76],
           [135.13, 54.73], [142.2, 59.04], [149.78, 59.66], [151.34, 59.5],
           [151.27, 58.78], [155.04, 59.14], [154.22, 59.76], [156.72, 61.43],
           [159.3, 61.77], [160.12, 60.54], [163.26, 62.47], [164.47, 62.55],
           [163.67, 61.14], [158.36, 58.06], [156.81, 57.83], [155.91, 56.77],
           [155.43, 55.38], [156.79, 51.01], [158.23, 51.94], [158.53, 52.96],
           [160.02, 53.2], [160.37, 54.34], [162.12, 54.86], [161.7, 55.29],
           [162.13, 56.12], [163.06, 56.16], [163.19, 57.62], [162.02, 58.24],
           [163.54, 59.87], [166.29, 59.79], [168.9, 60.57], [170.33, 59.88],
           [173.68, 61.65], [177.36, 62.52], [179.23, 62.3], [179.37, 62.98],
           [177.41, 64.61], [180, 64.98], [180, 68.96], [175.72, 69.88],
           [170.45, 70.1], [170.01, 69.65], [170.82, 69.01], [169.58, 68.69],
           [167.84, 69.58], [160.94, 69.44], [159.71, 69.72], [159.83, 70.45],
           [159, 70.87], [152.97, 70.84], [149.5, 72.2], [140.47, 72.85],
           [139.15, 72.42], [139.87, 71.49], [132.25, 71.84], [131.29, 70.79],
           [128.46, 71.98], [129.05, 72.4], [126.98, 73.57], [123.26, 73.74],
           [123.2, 72.97], [115.57, 73.75], [113.53, 73.34], [113.02, 73.98],
           [109.4, 74.18], [113.89, 75.33], [114.13, 75.85], [111.08, 76.71],
           [107.24, 76.48], [104.35, 77.7], [100.76, 76.43], [87.17, 75.12],
           [86.01, 74.46], [86.82, 73.94], [80.51, 73.65], [80.61, 72.58],
           [81.5, 71.75], [77.58, 72.27], [75.9, 71.87], [76.36, 71.15],
           [75.29, 71.34], [75.68, 72.3], [74.66, 72.83], [74.89, 72.12],
           [73.1, 71.45], [74.4, 70.63], [73.6, 69.63], [74.94, 68.99],
           [74.47, 68.33], [75.05, 67.76], [72.42, 66.17], [71.28, 66.32],
           [73.67, 68.41], [72.56, 69.02], [72.79, 70.39], [71.85, 71.41],
           [72.8, 72.22], [72.59, 72.78], [69.94, 73.04], [66.69, 71.03],
           [66.93, 69.45], [69.18, 68.62], [68.51, 68.09], [60.55, 69.85],
           [60.03, 69.52], [61.08, 68.94], [59.94, 68.28], [58.8, 68.88],
           [53.49, 68.2], [54.47, 68.81], [53.72, 68.86], [46.35, 66.67],
           [45.56, 67.01], [45.56, 67.57], [46.82, 67.69], [46.25, 68.25],
           [43.45, 68.57], [44.19, 67.95], [43.7, 67.35], [44.53, 66.76],
           [43.95, 66.07], [42.09, 66.48], [39.76, 65.5], [40.44, 64.76],
           [39.59, 64.52], [37.18, 65.14], [36.54, 64.76], [37.01, 63.85],
           [34.94, 64.41], [34.81, 65.9], [33.18, 66.63], [38.38, 66],
           [41.13, 66.79], [41.06, 67.46], [32.13, 69.91], [28.59, 69.06],
           [28.45, 68.36], [29.98, 67.7], [29.05, 66.94], [30.22, 65.81],
           [29.54, 64.95], [30.44, 64.2], [30.04, 63.55], [31.52, 62.87],
           [28.07, 60.5], [29.12, 60.03], [27.42, 58.72], [27.29, 57.47],
           [28.18, 56.17], [30.87, 55.55], [30.76, 54.81], [32.69, 53.35],
           [31.31, 53.07], [31.79, 52.1], [33.75, 52.34], [35.36, 50.58],
           [40.07, 49.6], [39.74, 47.9], [38.26, 47.55], [38.22, 47.1],
           [39.15, 47.04], [37.67, 46.64], [38.23, 46.24], [36.68, 45.24],
           [39.96, 43.43], [45.47, 42.5], [47.82, 41.15], [48.58, 41.81],
           [46.68, 44.61], [49.1, 46.4]],
        ],
        [
          [[93.78, 81.02], [91.18, 80.34], [97.76, 78.76], [99.94, 78.88],
           [100.19, 79.78], [95.94, 81.25], [93.78, 81.02]],
        ],
        [
          [[102.84, 79.28], [101.26, 79.23], [99.44, 77.92], [105.08, 78.31],
           [105.37, 78.71], [102.84, 79.28]],
        ],
        [
          [[138.83, 76.14], [136.97, 75.26], [138.96, 74.61], [140.61, 74.85],
           [144.3, 74.82], [145.09, 75.56], [138.83, 76.14]],
        ],
        [
          [[148.22, 75.35], [146.12, 75.17], [147.98, 74.78], [150.73, 75.08],
           [148.22, 75.35]],
        ],
        [
          [[139.86, 73.37], [143.6, 73.21], [142.06, 73.86], [139.86, 73.37]],
        ],
        [
          [[44.85, 80.59], [47.07, 80.56], [46.5, 80.25], [47.59, 80.01],
           [51.14, 80.55], [44.85, 80.59]],
        ],
        [
          [[22.73, 54.33], [22.76, 54.86], [21.27, 55.19], [19.66, 54.43],
           [22.73, 54.33]],
        ],
        [
          [[53.51, 73.75], [54.43, 73.63], [51.46, 72.01], [53.68, 70.76],
           [57.54, 70.72], [55.62, 71.54], [55.42, 72.37], [56.99, 73.33],
           [61.58, 75.26], [68.18, 76.23], [68.85, 76.54], [68.16, 76.94],
           [57.87, 75.61], [53.51, 73.75]],
        ],
        [
          [[142.91, 53.7], [142.21, 54.23], [142.61, 53.76], [141.68, 53.3],
           [142.18, 50.95], [141.91, 46.81], [142.09, 45.97], [142.75, 46.74],
           [143.51, 46.14], [142.56, 47.86], [143.17, 49.31], [144.65, 48.98],
           [142.91, 53.7]],
        ],
        [
          [[-174.93, 67.21], [-180, 68.96], [-180, 64.98], [-179.43, 65.4],
           [-179.88, 65.87], [-178.69, 66.11], [-178.36, 65.39],
           [-175.98, 64.92], [-172.96, 64.25], [-172.53, 65.44],
           [-169.9, 65.98], [-171.86, 66.91], [-174.57, 67.06],
           [-174.34, 66.34], [-175.01, 66.58], [-174.93, 67.21]],
        ],
        [
          [[-178.69, 70.89], [-177.58, 71.27], [-179.02, 71.56], [-180, 71.52],
           [-180, 70.83], [-178.69, 70.89]],
        ],
        [
          [[33.44, 45.97], [32.45, 45.33], [33.88, 44.36], [36.33, 45.11],
           [33.44, 45.97]],
        ],
      ],
    },
  },
  ukraine: {
    id: "ukraine",
    name: "Ukraine",
    labelPoint: [31.5, 49],
    note: "Closed to civil traffic since February 2022.",
    geometry: {
      type: "MultiPolygon",
      // prettier-ignore
      coordinates: [
        [
          [[31.79, 52.1], [30.93, 52.04], [30.56, 51.32], [23.53, 51.58],
           [23.92, 50.42], [22.09, 48.42], [24.87, 47.74], [27.52, 48.47],
           [29.12, 47.85], [30.02, 46.42], [29.07, 46.52], [28.23, 45.49],
           [28.68, 45.3], [29.6, 45.29], [30.75, 46.58], [31.68, 46.71],
           [35.01, 45.74], [34.96, 46.27], [39.74, 47.9], [40.07, 49.6],
           [35.36, 50.58], [33.75, 52.34], [31.79, 52.1]],
        ],
      ],
    },
  },
  belarus: {
    id: "belarus",
    name: "Belarus",
    labelPoint: [28, 53.5],
    note: "Closed to EU and UK airlines since 2021.",
    geometry: {
      type: "MultiPolygon",
      // prettier-ignore
      coordinates: [
        [
          [[28.18, 56.17], [26.49, 55.62], [25.54, 54.28], [23.48, 53.91],
           [23.8, 52.69], [23.2, 52.49], [23.53, 51.58], [29.25, 51.37],
           [30.56, 51.32], [30.93, 52.04], [31.79, 52.1], [31.31, 53.07],
           [32.69, 53.35], [30.76, 54.81], [30.87, 55.55], [28.18, 56.17]],
        ],
      ],
    },
  },
  "north-korea": {
    id: "north-korea",
    name: "North Korea",
    labelPoint: [127, 40.2],
    note: "Avoided by most airlines.",
    geometry: {
      type: "MultiPolygon",
      // prettier-ignore
      coordinates: [
        [
          [[130.64, 42.4], [129.99, 42.99], [128.05, 41.99], [128.21, 41.47],
           [126.87, 41.82], [124.27, 39.93], [125.39, 39.39], [124.71, 38.11],
           [125.69, 37.94], [128.21, 38.37], [127.53, 39.76], [129.71, 40.88],
           [129.67, 41.6], [130.64, 42.4]],
        ],
      ],
    },
  },
  iran: {
    id: "iran",
    name: "Iran",
    labelPoint: [54, 32.5],
    note: "Often closed or avoided during regional conflicts.",
    geometry: {
      type: "MultiPolygon",
      // prettier-ignore
      coordinates: [
        [
          [[48.57, 29.93], [50.12, 30.15], [51.52, 27.87], [53.49, 26.81],
           [56.97, 26.97], [57.4, 25.74], [61.5, 25.08], [61.87, 26.24],
           [63.32, 26.76], [62.73, 28.26], [60.87, 29.83], [61.78, 30.74],
           [60.54, 32.98], [61.12, 36.49], [57.33, 38.03], [52.26, 36.7],
           [49.2, 37.58], [48.01, 38.79], [48.06, 39.58], [46.14, 38.74],
           [44.79, 39.71], [44.11, 39.43], [44.23, 37.97], [46.08, 35.68],
           [45.42, 33.97], [47.33, 32.47], [48.57, 29.93]],
        ],
      ],
    },
  },
};

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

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
    (Math.atan2(y, x) * 180) / Math.PI,
    (Math.atan2(z, Math.sqrt(x * x + y * y)) * 180) / Math.PI,
  ];
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const add = (a: Vector, b: Vector): Vector => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const scale = (a: Vector, k: number): Vector => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: Vector) => Math.sqrt(dot(a, a));
const normalize = (a: Vector): Vector => {
  const length = norm(a);
  return length > 0 ? scale(a, 1 / length) : a;
};
const angleBetween = (a: Vector, b: Vector) =>
  Math.atan2(norm(cross(a, b)), dot(a, b));

/** Unit tangent at `from` pointing along the great circle towards `to`. */
function tangentTowards(from: Vector, to: Vector): Vector {
  return normalize(add(to, scale(from, -dot(from, to))));
}

function isAirspaceZone(input: unknown): input is AirspaceZone {
  return (
    typeof input === "object" &&
    input !== null &&
    "geometry" in input &&
    "name" in input &&
    !("type" in input)
  );
}

function featureToZone(
  feature: GeoJsonPolygonFeature,
  fallbackId: string,
): AirspaceZone | null {
  const geometry = feature.geometry;
  if (geometry?.type !== "Polygon" && geometry?.type !== "MultiPolygon") {
    return null;
  }
  const properties = feature.properties ?? {};
  const name =
    typeof properties.name === "string"
      ? properties.name
      : typeof properties.NAME === "string"
        ? properties.NAME
        : fallbackId;
  const id =
    typeof properties.id === "string"
      ? properties.id
      : feature.id !== undefined
        ? String(feature.id)
        : fallbackId;
  return {
    id,
    name,
    geometry,
    note: typeof properties.note === "string" ? properties.note : undefined,
  };
}

/**
 * Turn zone inputs (built-in ids, zones, or GeoJSON) into a flat list of
 * zones. Unknown ids and non-polygon features are skipped with a warning.
 */
export function resolveAirspaceZones(
  inputs: readonly AirspaceZoneInput[],
): AirspaceZone[] {
  const zones: AirspaceZone[] = [];
  inputs.forEach((input, index) => {
    const fallbackId = `zone-${index + 1}`;
    if (typeof input === "string") {
      const zone = AIRSPACE_ZONES[input as AirspaceZoneId];
      if (zone) zones.push(zone);
      else console.warn(`Unknown airspace zone "${input}"`);
      return;
    }
    if (isAirspaceZone(input)) {
      zones.push(input);
      return;
    }
    if (input.type === "Polygon" || input.type === "MultiPolygon") {
      zones.push({ id: fallbackId, name: fallbackId, geometry: input });
      return;
    }
    if (input.type === "Feature") {
      const zone = featureToZone(input, fallbackId);
      if (zone) zones.push(zone);
      return;
    }
    if (input.type === "FeatureCollection") {
      input.features.forEach((feature, featureIndex) => {
        const zone = featureToZone(
          feature,
          `${fallbackId}-${featureIndex + 1}`,
        );
        if (zone) zones.push(zone);
      });
    }
  });
  return zones;
}

/** The outer ring of every polygon in a zone, without the closing point. */
export function getAirspaceZoneRings(zone: AirspaceZone): Coordinates[][] {
  const polygons =
    zone.geometry.type === "Polygon"
      ? [zone.geometry.coordinates]
      : zone.geometry.coordinates;
  const rings: Coordinates[][] = [];
  for (const polygon of polygons) {
    const ring = polygon[0];
    if (!ring || ring.length < 3) continue;
    const first = ring[0];
    const last = ring[ring.length - 1];
    const open =
      first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring;
    if (open.length >= 3) rings.push(open);
  }
  return rings;
}

/** A point for the zone's label: its `labelPoint`, or the mean of its largest ring. */
export function getAirspaceZoneLabelPoint(zone: AirspaceZone): Coordinates {
  if (zone.labelPoint) return zone.labelPoint;
  let largest: Coordinates[] = [];
  let largestArea = -1;
  for (const ring of getAirspaceZoneRings(zone)) {
    const area = Math.abs(planarArea(ring));
    if (area > largestArea) {
      largestArea = area;
      largest = ring;
    }
  }
  if (largest.length === 0) return [0, 0];
  const sum = largest.reduce((total, point) => add(total, toVector(point)), [
    0, 0, 0,
  ] as Vector);
  return toCoordinates(normalize(sum));
}

function planarArea(ring: readonly Coordinates[]): number {
  let area = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const a = ring[index];
    const b = ring[(index + 1) % ring.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

/** Ray casting in longitude/latitude, trying the point's ±360° copies too. */
function ringContains(ring: readonly Coordinates[], point: Coordinates) {
  for (const shift of [0, 360, -360]) {
    const x = point[0] + shift;
    const y = point[1];
    let inside = false;
    for (
      let index = 0, previous = ring.length - 1;
      index < ring.length;
      previous = index, index += 1
    ) {
      const [xi, yi] = ring[index];
      const [xj, yj] = ring[previous];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    if (inside) return true;
  }
  return false;
}

/** True when `point` lies inside any polygon of `zone`. */
export function isInsideAirspaceZone(
  zone: AirspaceZone,
  point: Coordinates,
): boolean {
  return getAirspaceZoneRings(zone).some((ring) => ringContains(ring, point));
}

/** Longest edge, in degrees, before an edge is split for the crossing tests. */
const MAX_EDGE_DEGREES = 2;
/** Smallest distance a corner is moved off its border vertex, in km. */
const MIN_CORNER_OFFSET_KM = 0.5;
const EDGES_PER_CHUNK = 16;

type Edge = { a: Vector; b: Vector; normal: Vector };
type EdgeChunk = { center: Vector; radius: number; edges: Edge[] };
type PreparedZone = {
  zone: AirspaceZone;
  rings: Coordinates[][];
  chunks: EdgeChunk[];
  center: Vector;
  radius: number;
};

/** Bounding cap of a set of unit vectors: centre and angular radius. */
function boundingCap(points: readonly Vector[]) {
  const center = normalize(
    points.reduce((total, point) => add(total, point), [0, 0, 0] as Vector),
  );
  let radius = 0;
  for (const point of points) {
    radius = Math.max(radius, angleBetween(center, point));
  }
  // Edges between vertices bulge a little beyond them.
  return { center, radius: radius + 0.01 };
}

/** Split long edges in longitude/latitude, as they are drawn on the map. */
function densifyRing(ring: readonly Coordinates[]): Coordinates[] {
  const result: Coordinates[] = [];
  for (let index = 0; index < ring.length; index += 1) {
    const a = ring[index];
    const b = ring[(index + 1) % ring.length];
    result.push(a);
    const steps = Math.ceil(
      Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / MAX_EDGE_DEGREES,
    );
    for (let step = 1; step < steps; step += 1) {
      const t = step / steps;
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return result;
}

function prepareZone(zone: AirspaceZone): PreparedZone {
  const rings = getAirspaceZoneRings(zone).map(densifyRing);
  const chunks: EdgeChunk[] = [];
  const allVectors: Vector[] = [];
  for (const ring of rings) {
    const vectors = ring.map(toVector);
    allVectors.push(...vectors);
    for (let start = 0; start < vectors.length; start += EDGES_PER_CHUNK) {
      const edges: Edge[] = [];
      const points: Vector[] = [];
      for (
        let index = start;
        index < Math.min(vectors.length, start + EDGES_PER_CHUNK);
        index += 1
      ) {
        const a = vectors[index];
        const b = vectors[(index + 1) % vectors.length];
        edges.push({ a, b, normal: cross(a, b) });
        points.push(a, b);
      }
      chunks.push({ ...boundingCap(points), edges });
    }
  }
  return { zone, rings, chunks, ...boundingCap(allVectors) };
}

/** Smallest angle from `point` to the arc from `a` to `b` with `normal` = a × b. */
function angleToArc(point: Vector, a: Vector, b: Vector, normal: Vector) {
  const n = normalize(normal);
  const projected = add(point, scale(n, -dot(point, n)));
  if (norm(projected) > 1e-12) {
    const foot = normalize(projected);
    if (dot(cross(a, foot), normal) >= 0 && dot(cross(foot, b), normal) >= 0) {
      return Math.asin(Math.min(1, Math.abs(dot(point, n))));
    }
  }
  return Math.min(angleBetween(point, a), angleBetween(point, b));
}

/** Whether `point`, on the arc's great circle, lies between `a` and `b`. */
function onArc(point: Vector, a: Vector, b: Vector, normal: Vector) {
  return (
    dot(cross(a, point), normal) >= -1e-12 &&
    dot(cross(point, b), normal) >= -1e-12
  );
}

function arcsCross(
  a: Vector,
  b: Vector,
  abNormal: Vector,
  edge: Edge,
): boolean {
  const line = cross(abNormal, edge.normal);
  if (norm(line) < 1e-14) return false;
  const point = normalize(line);
  for (const candidate of [point, scale(point, -1)]) {
    if (
      onArc(candidate, a, b, abNormal) &&
      onArc(candidate, edge.a, edge.b, edge.normal)
    ) {
      return true;
    }
  }
  return false;
}

/** True when the great-circle arc from `a` to `b` crosses the zone's border. */
function arcCrossesZone(
  a: Vector,
  b: Vector,
  abNormal: Vector,
  zone: PreparedZone,
): boolean {
  if (angleToArc(zone.center, a, b, abNormal) > zone.radius) return false;
  for (const chunk of zone.chunks) {
    if (angleToArc(chunk.center, a, b, abNormal) > chunk.radius) continue;
    for (const edge of chunk.edges) {
      if (arcsCross(a, b, abNormal, edge)) return true;
    }
  }
  return false;
}

/**
 * Corners a shortest path can bend around: every vertex where the border
 * turns away from the zone (or runs straight), pushed `marginKm` outward.
 */
function outwardCorners(zone: PreparedZone, marginKm: number): Vector[] {
  // Corners exactly on the border would touch it, which the crossing test
  // rejects, so always step at least a few hundred metres off.
  const margin = Math.max(marginKm, MIN_CORNER_OFFSET_KM) / EARTH_RADIUS_KM;
  const corners: Vector[] = [];
  for (const ring of zone.rings) {
    const vectors = ring.map(toVector);
    // Rings may wind either way; corners turn the same way as the ring.
    const orientation = Math.sign(planarArea(ring)) || 1;
    for (let index = 0; index < vectors.length; index += 1) {
      const previous = vectors[(index - 1 + vectors.length) % vectors.length];
      const vertex = vectors[index];
      const next = vectors[(index + 1) % vectors.length];
      const turn = dot(cross(previous, vertex), next) * orientation;
      if (turn < -1e-9) continue;
      const back = tangentTowards(vertex, previous);
      const ahead = tangentTowards(vertex, next);
      let outward = scale(add(back, ahead), -1);
      if (norm(outward) < 1e-6) {
        // Straight border: step out on the side away from the zone.
        outward = scale(cross(vertex, ahead), -orientation);
      }
      outward = normalize(outward);
      corners.push(
        add(scale(vertex, Math.cos(margin)), scale(outward, Math.sin(margin))),
      );
    }
  }
  return corners;
}

export type AirspaceAvoidanceOptions = {
  /** How far each corner of the detour is moved outward from its border vertex, in km (default: 25) */
  marginKm?: number;
  /** Cruise speed in still air, in knots, for the time estimate (default: 480) */
  cruiseSpeedKnots?: number;
  /** Fuel burn in kg per hour, for the fuel estimate (default: 6000) */
  fuelBurnKgPerHour?: number;
  /** Points per 100 km in the returned paths (default: 2) */
  pointsPer100Km?: number;
};

export type AirspaceAvoidanceAnalysis = {
  /** The ideal great circle, densely sampled, longitudes unwrapped */
  greatCirclePath: Coordinates[];
  /** The detour, densely sampled, longitudes unwrapped; the great circle when nothing is in the way */
  path: Coordinates[];
  /** Origin, every corner the detour bends around, and destination */
  waypoints: Coordinates[];
  greatCircleKm: number;
  routeKm: number;
  /** routeKm − greatCircleKm */
  extraKm: number;
  /** Extra distance as a share of the great circle, 0 to 1+ */
  extraShare: number;
  greatCircleMinutes: number;
  routeMinutes: number;
  extraMinutes: number;
  /** Extra fuel in kg at `fuelBurnKgPerHour` */
  extraFuelKg: number;
  /** Extra CO₂ in kg (3.16 kg per kg of fuel) */
  extraCo2Kg: number;
  /** Zones the great circle crosses, which the detour goes around */
  blockedBy: AirspaceZone[];
  /** Zones left out because the origin or destination lies inside them */
  ignoredZones: AirspaceZone[];
  /** False when no way around was found; `path` is then the great circle */
  feasible: boolean;
  cruiseSpeedKnots: number;
  fuelBurnKgPerHour: number;
};

function unwrapPath(path: Coordinates[]): Coordinates[] {
  const result: Coordinates[] = [];
  for (const point of path) {
    const previous = result[result.length - 1];
    let longitude = point[0];
    if (previous) {
      while (longitude - previous[0] > 180) longitude -= 360;
      while (longitude - previous[0] < -180) longitude += 360;
    }
    result.push([longitude, point[1]]);
  }
  return result;
}

function samplePath(
  waypoints: readonly Coordinates[],
  pointsPer100Km: number,
): Coordinates[] {
  const path: Coordinates[] = [];
  for (let index = 0; index < waypoints.length - 1; index += 1) {
    const from = waypoints[index];
    const to = waypoints[index + 1];
    const count = Math.max(
      2,
      Math.ceil((greatCircleDistanceKm(from, to) / 100) * pointsPer100Km) + 1,
    );
    const leg = sampleGreatCircle(from, to, count);
    path.push(...(index === 0 ? leg : leg.slice(1)));
  }
  return unwrapPath(path);
}

/**
 * The shortest route from `from` to `to` that stays out of `zones`, compared
 * with the great circle: extra distance, time, fuel and CO₂.
 *
 * Zones that contain the origin or destination are left out, since the
 * flight could not avoid them anyway, and listed in `ignoredZones`.
 */
export function findAirspaceAvoidanceRoute(
  from: Coordinates,
  to: Coordinates,
  zones: readonly AirspaceZone[],
  {
    marginKm = AIRSPACE_DEFAULT_MARGIN_KM,
    cruiseSpeedKnots = AIRSPACE_DEFAULT_CRUISE_KNOTS,
    fuelBurnKgPerHour = AIRSPACE_DEFAULT_FUEL_BURN_KG_PER_HOUR,
    pointsPer100Km = 2,
  }: AirspaceAvoidanceOptions = {},
): AirspaceAvoidanceAnalysis {
  const ignoredZones: AirspaceZone[] = [];
  const active: PreparedZone[] = [];
  for (const zone of zones) {
    if (isInsideAirspaceZone(zone, from) || isInsideAirspaceZone(zone, to)) {
      ignoredZones.push(zone);
    } else {
      active.push(prepareZone(zone));
    }
  }

  const start = toVector(from);
  const end = toVector(to);
  const crosses = (a: Vector, b: Vector, only?: PreparedZone[]): boolean => {
    const normal = cross(a, b);
    if (norm(normal) < 1e-9 && dot(a, b) < 0) {
      // (Near-)antipodal: check the path sampleGreatCircle draws, in halves.
      const middle = toVector(
        sampleGreatCircle(toCoordinates(a), toCoordinates(b), 3)[1],
      );
      return crosses(a, middle, only) || crosses(middle, b, only);
    }
    return (only ?? active).some((zone) => arcCrossesZone(a, b, normal, zone));
  };
  const blocked = active.filter((zone) => crosses(start, end, [zone]));

  let waypoints: Coordinates[] = [from, to];
  let feasible = true;

  if (blocked.length > 0) {
    // Visibility graph: origin, destination and every outward corner that is
    // not inside another zone. A* with lazy edge checks: an edge is tested
    // for crossings only when it would shorten the best known path.
    const nodes: Vector[] = [start, end];
    for (const zone of active) {
      for (const corner of outwardCorners(zone, marginKm)) {
        const coordinates = toCoordinates(corner);
        if (
          !active.some((other) => isInsideAirspaceZone(other.zone, coordinates))
        ) {
          nodes.push(corner);
        }
      }
    }
    const count = nodes.length;
    const cost = new Float64Array(count).fill(Number.POSITIVE_INFINITY);
    const estimate = new Float64Array(count).fill(Number.POSITIVE_INFINITY);
    const previous = new Int32Array(count).fill(-1);
    const done = new Uint8Array(count);
    const heuristic = nodes.map((node) => angleBetween(node, end));
    cost[0] = 0;
    estimate[0] = heuristic[0];

    for (;;) {
      let current = -1;
      for (let index = 0; index < count; index += 1) {
        if (
          !done[index] &&
          estimate[index] < Number.POSITIVE_INFINITY &&
          (current === -1 || estimate[index] < estimate[current])
        ) {
          current = index;
        }
      }
      if (current === -1 || current === 1) break;
      done[current] = 1;
      for (let index = 1; index < count; index += 1) {
        if (done[index]) continue;
        const candidate =
          cost[current] + angleBetween(nodes[current], nodes[index]);
        if (candidate >= cost[index]) continue;
        if (crosses(nodes[current], nodes[index])) continue;
        cost[index] = candidate;
        estimate[index] = candidate + heuristic[index];
        previous[index] = current;
      }
    }

    if (previous[1] === -1) {
      feasible = false;
    } else {
      const chain: Coordinates[] = [];
      for (let index = 1; index !== -1; index = previous[index]) {
        chain.unshift(
          index === 0 ? from : index === 1 ? to : toCoordinates(nodes[index]),
        );
      }
      waypoints = chain;
    }
  }

  const greatCirclePath = samplePath([from, to], pointsPer100Km);
  const path =
    waypoints.length > 2
      ? samplePath(waypoints, pointsPer100Km)
      : greatCirclePath;
  const greatCircleKm = greatCircleDistanceKm(from, to);
  let routeKm = 0;
  for (let index = 0; index < waypoints.length - 1; index += 1) {
    routeKm += greatCircleDistanceKm(waypoints[index], waypoints[index + 1]);
  }
  const extraKm = Math.max(0, routeKm - greatCircleKm);
  const kmPerMinute = (cruiseSpeedKnots * KM_PER_NAUTICAL_MILE) / 60;
  const minutes = (km: number) =>
    kmPerMinute > 0 ? km / kmPerMinute : Number.POSITIVE_INFINITY;
  const extraMinutes = minutes(extraKm);
  const extraFuelKg = (extraMinutes / 60) * fuelBurnKgPerHour;

  return {
    greatCirclePath,
    path,
    waypoints,
    greatCircleKm,
    routeKm,
    extraKm,
    extraShare: greatCircleKm > 0 ? extraKm / greatCircleKm : 0,
    greatCircleMinutes: minutes(greatCircleKm),
    routeMinutes: minutes(routeKm),
    extraMinutes,
    extraFuelKg,
    extraCo2Kg: extraFuelKg * CO2_PER_KG_FUEL,
    blockedBy: blocked.map((zone) => zone.zone),
    ignoredZones,
    feasible,
    cruiseSpeedKnots,
    fuelBurnKgPerHour,
  };
}

/** Minutes as "2h 05m" or "45 min". */
export function formatAirspaceMinutes(minutes: number): string {
  if (!Number.isFinite(minutes)) return "–";
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  return hours > 0
    ? `${hours}h ${String(total % 60).padStart(2, "0")}m`
    : `${total} min`;
}
