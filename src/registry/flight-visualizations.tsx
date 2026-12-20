"use client";

import bearing from "@turf/bearing";
import greatCircle from "@turf/great-circle";
import * as MapLibreGL from "maplibre-gl";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import {
  MapMarker,
  MarkerContent,
  MarkerLabel,
  useMap,
} from "@/components/ui/map";

import type { AirportRef } from "./flight-airports";
import { resolveAirport } from "./flight-airports-utils";
import {
  getSubsolarPoint,
  getTerminatorLine,
  type SunTime,
} from "./flight-sun";
import {
  fetchWindField,
  sampleWindField,
  type WindField,
  type WindFieldBounds,
  type WindPressureLevel,
} from "./flight-wind";
import {
  ETOPS_ALTERNATES,
  ETOPS_DEFAULT_SPEED_KNOTS,
  analyzeEtopsPath,
  getEtopsRadiusKm,
  getEtopsAlternateKey,
  getEtopsLimitCrossing,
  getEtopsSampleAt,
  greatCircleDistanceKm,
  sampleGreatCircle,
  type EtopsAlternate,
  type EtopsAlternateInput,
  type EtopsRouteAnalysis,
  type EtopsRouteSample,
} from "./flight-etops";
import {
  AIRSPACE_DEFAULT_CRUISE_KNOTS,
  AIRSPACE_DEFAULT_FUEL_BURN_KG_PER_HOUR,
  AIRSPACE_DEFAULT_MARGIN_KM,
  findAirspaceAvoidanceRoute,
  formatAirspaceMinutes,
  getAirspaceZoneLabelPoint,
  getAirspaceZoneRings,
  resolveAirspaceZones,
  type AirspaceAvoidanceAnalysis,
  type AirspaceZoneInput,
} from "./flight-airspace";

type FlightMapTheme = "light" | "dark";

function getDocumentTheme(): FlightMapTheme | null {
  if (typeof document === "undefined") return null;
  if (document.documentElement.classList.contains("dark")) return "dark";
  if (document.documentElement.classList.contains("light")) return "light";
  return null;
}

function getSystemTheme(): FlightMapTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/**
 * Resolves light/dark the same way as Map’s basemap: `html` class (e.g. next-themes)
 * or `prefers-color-scheme` when unset.
 */
export function useFlightMapTheme(): FlightMapTheme {
  const [theme, setTheme] = useState<FlightMapTheme>(
    () => getDocumentTheme() ?? getSystemTheme(),
  );

  useEffect(() => {
    // The class can change between the first render and this effect (a page
    // that set it unmounting during a client navigation), so re-read it.
    const sync = () => setTheme(getDocumentTheme() ?? getSystemTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = (e: MediaQueryListEvent) => {
      if (!getDocumentTheme()) setTheme(e.matches ? "dark" : "light");
    };
    mediaQuery.addEventListener("change", onSystem);

    return () => {
      observer.disconnect();
      mediaQuery.removeEventListener("change", onSystem);
    };
  }, []);

  return theme;
}

/** Default ink for routes drawn on a light basemap. */
const ROUTE_INK_LIGHT = "#0f172a";
/** Default ink for routes drawn on a dark basemap. */
const ROUTE_INK_DARK = "#e8e8e8";

/** Relative luminance (0–1) of a CSS color, or null when it can't be read. */
function cssColorLuminance(value: unknown): number | null {
  if (typeof value !== "string" || typeof document === "undefined") {
    return null;
  }
  // The canvas normalizes any CSS color to #rrggbb or rgba(r, g, b, a).
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  context.fillStyle = "#010203";
  context.fillStyle = value;
  const normalized = context.fillStyle;
  if (normalized === "#010203" && value.trim() !== "#010203") return null;
  const channels = normalized.startsWith("#")
    ? [1, 3, 5].map((i) => parseInt(normalized.slice(i, i + 2), 16))
    : (normalized.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  if (channels.length < 3 || channels.some(Number.isNaN)) return null;
  const [r, g, b] = channels.map((channel) => channel / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Whether the enclosing map's basemap is dark, read from its background
 * layer, so a `<Map theme="light">` on a dark page still gets dark ink.
 * Null until the style is loaded or when it has no plain background color.
 */
function useBasemapIsDark(): boolean | null {
  const { map, isLoaded } = useMap();
  const [isDark, setIsDark] = useState<boolean | null>(null);
  useEffect(() => {
    if (!map || !isLoaded) return;
    const read = () => {
      const background = map
        .getStyle()
        ?.layers?.find((layer) => layer.type === "background");
      const luminance = background
        ? cssColorLuminance(
            map.getPaintProperty(background.id, "background-color"),
          )
        : null;
      setIsDark(luminance === null ? null : luminance < 0.4);
    };
    read();
    map.on("styledata", read);
    return () => {
      map.off("styledata", read);
    };
  }, [map, isLoaded]);
  return isDark;
}

/**
 * The default route ink for the enclosing basemap: light ink on a dark
 * basemap, dark ink on a light one. Falls back to the page theme until the
 * basemap can be read.
 */
function useRouteInk(): string {
  const pageTheme = useFlightMapTheme();
  const basemapIsDark = useBasemapIsDark();
  const dark = basemapIsDark ?? pageTheme === "dark";
  return dark ? ROUTE_INK_DARK : ROUTE_INK_LIGHT;
}

type Coordinates = [number, number];
type RouteGeometry =
  | { type: "LineString"; coordinates: Coordinates[] }
  | { type: "MultiLineString"; coordinates: Coordinates[][] };

export type GeoJsonFeature = {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry:
    | RouteGeometry
    | { type: "Point"; coordinates: Coordinates }
    | { type: "Polygon"; coordinates: Coordinates[][] }
    | { type: "MultiPolygon"; coordinates: Coordinates[][][] };
};

export type GeoJsonCollection = {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
};

export type OverlayLayer = {
  id: string;
  source: string;
  type: "line" | "circle" | "symbol" | "fill";
  minzoom?: number;
  maxzoom?: number;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
  filter?: MapLibreGL.FilterSpecification;
};

type OverlayImageResource = {
  id: string;
  signature: string;
  create: () => ImageData;
  pixelRatio?: number;
};

// Overlay layers keep paint/layout as open-ended records, while maplibre-gl v6
// types the setters per property key; derive the parameter types so dynamic
// updates compile against both v5 and v6.
type SetPaintPropertyArgs = Parameters<MapLibreGL.Map["setPaintProperty"]>;
type SetLayoutPropertyArgs = Parameters<MapLibreGL.Map["setLayoutProperty"]>;

const EMPTY_COLLECTION: GeoJsonCollection = {
  type: "FeatureCollection",
  features: [],
};

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function colorWithAlpha(color: string, alpha: number) {
  const normalized = color.trim();
  const shortHex = /^#([\da-f])([\da-f])([\da-f])$/i.exec(normalized);
  const longHex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(normalized);
  const channels = shortHex
    ? shortHex.slice(1).map((channel) => Number.parseInt(channel + channel, 16))
    : longHex
      ? longHex.slice(1).map((channel) => Number.parseInt(channel, 16))
      : [15, 23, 42];
  return `rgba(${channels[0]},${channels[1]},${channels[2]},${clamp(alpha)})`;
}

function normalizeLongitude(longitude: number) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

function resolveRef(ref: AirportRef): Coordinates | null {
  try {
    return resolveAirport(ref);
  } catch (error) {
    console.warn(error);
    return null;
  }
}

function normalizeRefKey(ref: AirportRef) {
  return typeof ref === "string"
    ? `code:${ref.toUpperCase()}`
    : `coordinate:${ref[0]},${ref[1]}`;
}

function resolveRefKey(key: string): Coordinates | null {
  if (key.startsWith("code:")) return resolveRef(key.slice(5));
  const [longitude, latitude] = key.slice(11).split(",").map(Number);
  return resolveRef([longitude, latitude]);
}

function routeLabel(ref: AirportRef) {
  if (typeof ref === "string") return ref.toUpperCase();
  return `${ref[1].toFixed(2)}°, ${ref[0].toFixed(2)}°`;
}

function makeArcGeometry(
  from: Coordinates,
  to: Coordinates,
  npoints = 100,
): RouteGeometry {
  if (from[0] === to[0] && from[1] === to[1]) {
    return { type: "LineString", coordinates: [from, to] };
  }

  try {
    const geometry = greatCircle(from, to, { npoints }).geometry;
    if (geometry.type === "MultiLineString") {
      return {
        type: "MultiLineString",
        coordinates: geometry.coordinates as Coordinates[][],
      };
    }
    return {
      type: "LineString",
      coordinates: geometry.coordinates as Coordinates[],
    };
  } catch {
    return { type: "LineString", coordinates: [from, to] };
  }
}

function flattenGeometry(geometry: RouteGeometry): Coordinates[] {
  const segments =
    geometry.type === "LineString"
      ? [geometry.coordinates]
      : geometry.coordinates;
  const result: Coordinates[] = [];

  for (const segment of segments) {
    for (const coordinate of segment) {
      if (result.length === 0) {
        result.push(coordinate);
        continue;
      }

      const previous = result[result.length - 1];
      let longitude = coordinate[0];
      while (longitude - previous[0] > 180) longitude -= 360;
      while (longitude - previous[0] < -180) longitude += 360;
      result.push([longitude, coordinate[1]]);
    }
  }

  return result;
}

function makeArcCoordinates(from: Coordinates, to: Coordinates, npoints = 100) {
  return flattenGeometry(makeArcGeometry(from, to, npoints));
}

function positionAlong(
  coordinates: Coordinates[],
  progress: number,
): { coordinate: Coordinates; heading: number } {
  if (coordinates.length === 0) {
    return { coordinate: [0, 0], heading: 0 };
  }
  if (coordinates.length === 1) {
    return {
      coordinate: [normalizeLongitude(coordinates[0][0]), coordinates[0][1]],
      heading: 0,
    };
  }

  const scaled = clamp(progress) * (coordinates.length - 1);
  const index = Math.min(Math.floor(scaled), coordinates.length - 2);
  const localProgress = scaled - index;
  const current = coordinates[index];
  const next = coordinates[index + 1];
  const coordinate: Coordinates = [
    normalizeLongitude(current[0] + (next[0] - current[0]) * localProgress),
    current[1] + (next[1] - current[1]) * localProgress,
  ];
  const heading = bearing(
    [normalizeLongitude(current[0]), current[1]],
    [normalizeLongitude(next[0]), next[1]],
  );

  return { coordinate, heading };
}

function coordinatesToGeometry(coordinates: Coordinates[]): RouteGeometry {
  if (coordinates.length < 2) {
    return {
      type: "LineString",
      coordinates:
        coordinates.length === 1 ? [coordinates[0], coordinates[0]] : [],
    };
  }

  const segments: Coordinates[][] = [[]];
  for (const coordinate of coordinates) {
    const normalized: Coordinates = [
      normalizeLongitude(coordinate[0]),
      coordinate[1],
    ];
    const segment = segments[segments.length - 1];
    const previous = segment[segment.length - 1];
    if (previous && Math.abs(normalized[0] - previous[0]) > 180) {
      // Interpolate the latitude where the path crosses the antimeridian and
      // extend both segments to ±180° so the split leaves no visible gap.
      const seam = previous[0] > 0 ? 180 : -180;
      const unwrapped = normalized[0] + (seam > 0 ? 360 : -360);
      const span = unwrapped - previous[0];
      const seamLatitude =
        span === 0
          ? previous[1]
          : previous[1] +
            ((seam - previous[0]) / span) * (normalized[1] - previous[1]);
      if (previous[0] !== seam) segment.push([seam, seamLatitude]);
      segments.push(
        normalized[0] === -seam
          ? [normalized]
          : [[-seam, seamLatitude], normalized],
      );
    } else {
      segment.push(normalized);
    }
  }

  const validSegments = segments.filter((segment) => segment.length >= 2);
  if (validSegments.length <= 1) {
    return {
      type: "LineString",
      coordinates: validSegments[0] ?? coordinates.slice(0, 2),
    };
  }
  return { type: "MultiLineString", coordinates: validSegments };
}

function splitArc(
  coordinates: Coordinates[],
  progress: number,
): { completed: RouteGeometry; remaining: RouteGeometry } {
  const scaled = clamp(progress) * Math.max(0, coordinates.length - 1);
  const index = Math.min(
    Math.floor(scaled),
    Math.max(0, coordinates.length - 2),
  );
  const current = coordinates[index] ?? coordinates[0] ?? [0, 0];
  const next = coordinates[index + 1] ?? current;
  const local = scaled - index;
  const splitPoint: Coordinates = [
    current[0] + (next[0] - current[0]) * local,
    current[1] + (next[1] - current[1]) * local,
  ];

  const completed = [...coordinates.slice(0, index + 1), splitPoint];
  const remaining = [splitPoint, ...coordinates.slice(index + 1)];
  return {
    completed: coordinatesToGeometry(completed),
    remaining: coordinatesToGeometry(remaining),
  };
}

function useGeoJsonOverlay(
  sourceId: string,
  data: GeoJsonCollection,
  layers: readonly OverlayLayer[],
  sourceOptions?: Partial<MapLibreGL.GeoJSONSourceSpecification>,
  imageResource?: OverlayImageResource,
) {
  const { map, isLoaded } = useMap();
  const layerIds = layers.map((layer) => layer.id).join("|");
  const imageId = imageResource?.id;
  const imagePixelRatio = imageResource?.pixelRatio;

  useEffect(() => {
    if (!map || !isLoaded || map.getSource(sourceId)) return;

    if (imageResource && !map.hasImage(imageResource.id)) {
      map.addImage(imageResource.id, imageResource.create(), {
        pixelRatio: imageResource.pixelRatio,
      });
    }
    map.addSource(sourceId, {
      type: "geojson",
      data: data as MapLibreGL.GeoJSONSourceSpecification["data"],
      ...sourceOptions,
    });
    for (const layer of layers) {
      map.addLayer(layer as unknown as MapLibreGL.AddLayerObject);
    }

    return () => {
      try {
        for (const layerId of layerIds.split("|").reverse()) {
          if (map.getLayer(layerId)) map.removeLayer(layerId);
        }
        if (map.getSource(sourceId)) map.removeSource(sourceId);
        if (imageId && map.hasImage(imageId)) map.removeImage(imageId);
      } catch {
        // The map or its style may already be disposed.
      }
    };
    // Layer definitions are updated by the effects below without remounting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, isLoaded, sourceId, layerIds, imageId, imagePixelRatio]);

  useEffect(() => {
    if (!map || !isLoaded || !imageResource) return;
    const image = imageResource.create();
    if (map.hasImage(imageResource.id)) {
      map.updateImage(imageResource.id, image);
    } else {
      map.addImage(imageResource.id, image, {
        pixelRatio: imageResource.pixelRatio,
      });
    }
    // The signature intentionally controls image regeneration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageResource?.signature, isLoaded, map]);

  useEffect(() => {
    if (!map || !isLoaded) return;
    const source = map.getSource(sourceId) as MapLibreGL.GeoJSONSource;
    source?.setData(data as MapLibreGL.GeoJSONSourceSpecification["data"]);
  }, [data, isLoaded, map, sourceId]);

  useEffect(() => {
    if (!map || !isLoaded) return;
    for (const layer of layers) {
      if (!map.getLayer(layer.id)) continue;
      if (layer.paint) {
        for (const [property, value] of Object.entries(layer.paint)) {
          map.setPaintProperty(
            layer.id,
            property as SetPaintPropertyArgs[1],
            value as SetPaintPropertyArgs[2],
          );
        }
      }
      if (layer.layout) {
        for (const [property, value] of Object.entries(layer.layout)) {
          map.setLayoutProperty(
            layer.id,
            property as SetLayoutPropertyArgs[1],
            value as SetLayoutPropertyArgs[2],
          );
        }
      }
      if (layer.filter) map.setFilter(layer.id, layer.filter);
    }
  }, [isLoaded, layers, map]);
}

const noopUnsubscribe = () => {};

/**
 * The map's bearing, kept current while the map rotates, so icons rotated
 * in screen space (by a CSS transform) can point along a geographic heading
 * on a rotated map, e.g. under FlightChaseCamera.
 */
function useMapBearing() {
  const { map } = useMap();
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!map) return noopUnsubscribe;
      map.on("rotate", onChange);
      return () => {
        map.off("rotate", onChange);
      };
    },
    [map],
  );
  return useSyncExternalStore(
    subscribe,
    () => map?.getBearing() ?? 0,
    () => 0,
  );
}

function PlaneGlyph({ size = 24 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d="M12 2.5c.75 0 1.35.6 1.35 1.35v5.1l6.1 3.65v1.75l-6.1-1.85v4.2l2.1 1.55v1.35L12 18.7l-3.45.9v-1.35l2.1-1.55v-4.2l-6.1 1.85V12.6l6.1-3.65v-5.1c0-.75.6-1.35 1.35-1.35Z"
        fill="currentColor"
      />
    </svg>
  );
}

function EndpointMarker({
  refValue,
  showLabel,
}: {
  refValue: AirportRef;
  showLabel: boolean;
}) {
  const coordinates = resolveRef(refValue);
  if (!coordinates) return null;
  return (
    <MapMarker longitude={coordinates[0]} latitude={coordinates[1]}>
      <MarkerContent>
        <div className="size-3 rounded-full border-2 border-white bg-slate-950 shadow-md" />
        {showLabel ? <MarkerLabel>{routeLabel(refValue)}</MarkerLabel> : null}
      </MarkerContent>
    </MapMarker>
  );
}

export type FlightTrackerProps = {
  from: AirportRef;
  to: AirportRef;
  /** Controlled flight progress from 0 to 1. */
  progress: number;
  id?: string;
  completedColor?: string;
  remainingColor?: string;
  width?: number;
  showAirports?: boolean;
  showLabel?: boolean;
  altitude?: number;
  speed?: number;
  showInfo?: boolean;
  /** Custom content shown in the aircraft info card beside progress. */
  children?: ReactNode;
  icon?: ReactNode;
  iconSize?: number;
  npoints?: number;
};

/** A controlled, single-flight progress overlay with completed/remaining paths. */
function FlightTracker({
  from,
  to,
  progress,
  id: propId,
  completedColor: completedColorProp,
  remainingColor = "#94a3b8",
  width = 3,
  showAirports = true,
  showLabel = true,
  altitude,
  speed,
  showInfo = true,
  children,
  icon,
  iconSize = 26,
  npoints = 140,
}: FlightTrackerProps) {
  const routeInk = useRouteInk();
  const completedColor = completedColorProp ?? routeInk;
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `flight-tracker-source-${id}`;
  const layerId = `flight-tracker-layer-${id}`;
  const fromKey = normalizeRefKey(from);
  const toKey = normalizeRefKey(to);
  const fromCoordinates = useMemo(() => resolveRefKey(fromKey), [fromKey]);
  const toCoordinates = useMemo(() => resolveRefKey(toKey), [toKey]);
  const coordinates = useMemo(
    () =>
      fromCoordinates && toCoordinates
        ? makeArcCoordinates(fromCoordinates, toCoordinates, npoints)
        : [],
    [fromCoordinates, toCoordinates, npoints],
  );
  const safeProgress = clamp(progress);
  const position = useMemo(
    () => positionAlong(coordinates, safeProgress),
    [coordinates, safeProgress],
  );
  const data = useMemo<GeoJsonCollection>(() => {
    if (coordinates.length < 2) return EMPTY_COLLECTION;
    const arc = splitArc(coordinates, safeProgress);
    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { segment: "remaining" },
          geometry: arc.remaining,
        },
        {
          type: "Feature",
          properties: { segment: "completed" },
          geometry: arc.completed,
        },
      ],
    };
  }, [coordinates, safeProgress]);
  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: layerId,
        source: sourceId,
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "match",
            ["get", "segment"],
            "completed",
            completedColor,
            remainingColor,
          ],
          "line-opacity": ["match", ["get", "segment"], "completed", 1, 0.5],
          "line-width": width,
        },
      },
    ],
    [completedColor, layerId, remainingColor, sourceId, width],
  );

  useGeoJsonOverlay(sourceId, data, layers);
  const mapBearing = useMapBearing();
  if (!fromCoordinates || !toCoordinates || coordinates.length < 2) return null;

  return (
    <>
      {showAirports ? (
        <>
          <EndpointMarker refValue={from} showLabel={showLabel} />
          <EndpointMarker refValue={to} showLabel={showLabel} />
        </>
      ) : null}
      <MapMarker
        longitude={position.coordinate[0]}
        latitude={position.coordinate[1]}
      >
        <MarkerContent className="cursor-default">
          <div
            className="text-slate-950 drop-shadow-[0_2px_3px_rgba(255,255,255,0.95)]"
            style={{
              transform: `rotate(${position.heading - mapBearing}deg)`,
            }}
          >
            {icon ?? <PlaneGlyph size={iconSize} />}
          </div>
          {showInfo ? (
            <div className="absolute top-full left-1/2 mt-2 min-w-40 -translate-x-1/2 rounded-xl border border-black/10 bg-white/95 px-3 py-2 text-[10px] whitespace-nowrap text-slate-600 shadow-lg backdrop-blur">
              <div className="flex items-center justify-between gap-3 font-semibold text-slate-950">
                <div>
                  {children ?? `${routeLabel(from)} → ${routeLabel(to)}`}
                </div>
                <span>{Math.round(safeProgress * 100)}%</span>
              </div>
              {altitude !== undefined || speed !== undefined ? (
                <div className="mt-1 flex items-center gap-2">
                  {altitude !== undefined ? (
                    <span>{altitude.toLocaleString()} ft</span>
                  ) : null}
                  {speed !== undefined ? <span>{speed} kt</span> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </MarkerContent>
      </MapMarker>
    </>
  );
}

export type FlightRouteLabelSize = "sm" | "md" | "lg";
export type FlightRouteLabelMode = "route" | "aircraft";
export type FlightRouteLabelPosition = "top" | "right" | "bottom" | "left";

export type FlightRouteLabelAnimateConfig = {
  /** Milliseconds for a complete route traversal (default: 7200). */
  duration?: number;
  /** Restart at the beginning after reaching the destination (default: true). */
  loop?: boolean;
};

const FLIGHT_ROUTE_LABEL_SIZE_CLASSES: Record<FlightRouteLabelSize, string> = {
  sm: "rounded px-1.5 py-0.5 text-[9px]",
  md: "rounded-md px-2 py-1 text-[10px]",
  lg: "rounded-lg px-3 py-1.5 text-xs",
};

const FLIGHT_ROUTE_LABEL_POSITION_CLASSES: Record<
  FlightRouteLabelPosition,
  string
> = {
  top: "bottom-full left-1/2 mb-2 -translate-x-1/2",
  right: "top-1/2 left-full ml-2 -translate-y-1/2",
  bottom: "top-full left-1/2 mt-2 -translate-x-1/2",
  left: "top-1/2 right-full mr-2 -translate-y-1/2",
};

export type FlightRouteLabelProps = {
  from: AirportRef;
  to: AirportRef;
  children: ReactNode;
  /** Fixed route annotation or an aircraft-following label (default: "route"). */
  mode?: FlightRouteLabelMode;
  position?: number;
  rotate?: boolean;
  offset?: [number, number];
  /** Controls the label type scale and spacing (default: "md"). */
  size?: FlightRouteLabelSize;
  /** Label placement around the aircraft in aircraft mode (default: "right"). */
  labelPosition?: FlightRouteLabelPosition;
  /** Enables aircraft movement; only used in aircraft mode. */
  animate?: boolean | FlightRouteLabelAnimateConfig;
  /** Custom aircraft icon; only used in aircraft mode. */
  icon?: ReactNode;
  /** Aircraft icon size in pixels (default: 22). */
  iconSize?: number;
  className?: string;
  npoints?: number;
};

function FlightRouteLabelCard({
  children,
  size,
  className,
}: {
  children: ReactNode;
  size: FlightRouteLabelSize;
  className?: string;
}) {
  return (
    <div
      className={`border border-black/10 bg-white/94 font-semibold whitespace-nowrap text-slate-800 shadow-[0_4px_14px_rgba(15,23,42,0.12)] backdrop-blur ${FLIGHT_ROUTE_LABEL_SIZE_CLASSES[size]} ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

function MovingFlightRouteLabel({
  coordinates,
  children,
  position,
  offset,
  size,
  labelPosition,
  animate,
  icon,
  iconSize,
  className,
}: {
  coordinates: Coordinates[];
  children: ReactNode;
  position: number;
  offset: [number, number];
  size: FlightRouteLabelSize;
  labelPosition: FlightRouteLabelPosition;
  animate?: boolean | FlightRouteLabelAnimateConfig;
  icon?: ReactNode;
  iconSize: number;
  className?: string;
}) {
  const { map } = useMap();
  const markerRef = useRef<MapLibreGL.Marker | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const [markerElement, setMarkerElement] = useState<HTMLDivElement | null>(
    null,
  );
  const isAnimated = Boolean(animate);
  const duration =
    typeof animate === "object"
      ? Math.max(250, animate.duration ?? 7200)
      : 7200;
  const loop = typeof animate === "object" ? (animate.loop ?? true) : true;
  const startProgress = clamp(position) >= 1 ? 0 : clamp(position);
  const initialHeading = positionAlong(
    coordinates,
    isAnimated ? startProgress : clamp(position),
  ).heading;

  const updateMarker = useCallback(
    (progress: number) => {
      const marker = markerRef.current;
      if (!marker || coordinates.length < 2) return;
      const current = positionAlong(coordinates, progress);
      marker.setLngLat(current.coordinate);
      if (planeRef.current) {
        planeRef.current.style.transform = `rotate(${current.heading}deg)`;
      }
    },
    [coordinates],
  );

  useEffect(() => {
    if (!map || coordinates.length < 2) return;
    let mounted = true;
    const element = document.createElement("div");
    const initial = positionAlong(coordinates, 0);
    const marker = new MapLibreGL.Marker({
      element,
      anchor: "center",
      rotationAlignment: "map",
      pitchAlignment: "map",
    })
      .setLngLat(initial.coordinate)
      .addTo(map);

    markerRef.current = marker;
    queueMicrotask(() => {
      if (mounted) setMarkerElement(element);
    });

    return () => {
      mounted = false;
      marker.remove();
      markerRef.current = null;
      planeRef.current = null;
    };
  }, [coordinates, map]);

  useEffect(() => {
    if (isAnimated) return;
    updateMarker(clamp(position));
  }, [isAnimated, position, updateMarker]);

  useEffect(() => {
    if (!isAnimated || coordinates.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      updateMarker(startProgress);
      return;
    }

    const startedAt = performance.now();
    const remainingSpan = Math.max(0.000001, 1 - startProgress);
    const update = (now: number) => {
      const elapsedProgress = (now - startedAt) / duration;
      const rawProgress = startProgress + elapsedProgress;
      if (rawProgress >= 1 && !loop) {
        updateMarker(1);
        return;
      }
      const progress = loop
        ? startProgress + ((rawProgress - startProgress) % remainingSpan)
        : rawProgress;
      updateMarker(progress);
      frameRef.current = requestAnimationFrame(update);
    };

    frameRef.current = requestAnimationFrame(update);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [coordinates, duration, isAnimated, loop, startProgress, updateMarker]);

  if (coordinates.length < 2 || !markerElement) return null;
  return createPortal(
    <div
      className="relative flex items-center justify-center text-slate-950"
      style={{ width: iconSize, height: iconSize }}
    >
      <div
        ref={planeRef}
        className="flex items-center justify-center drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)] will-change-transform"
        style={{
          width: iconSize,
          height: iconSize,
          transform: `rotate(${initialHeading}deg)`,
        }}
      >
        {icon ?? <PlaneGlyph size={iconSize} />}
      </div>
      <div
        className={`absolute ${FLIGHT_ROUTE_LABEL_POSITION_CLASSES[labelPosition]}`}
      >
        <div style={{ transform: `translate(${offset[0]}px, ${offset[1]}px)` }}>
          <FlightRouteLabelCard size={size} className={className}>
            {children}
          </FlightRouteLabelCard>
        </div>
      </div>
    </div>,
    markerElement,
  );
}

/** Places a fixed route annotation or a label that follows an aircraft. */
function FlightRouteLabel({
  from,
  to,
  children,
  mode = "route",
  position = 0.5,
  rotate = false,
  offset = [0, 0],
  size = "md",
  labelPosition = "right",
  animate,
  icon,
  iconSize = 22,
  className,
  npoints = 100,
}: FlightRouteLabelProps) {
  const fromKey = normalizeRefKey(from);
  const toKey = normalizeRefKey(to);
  const coordinates = useMemo(() => {
    const fromCoordinates = resolveRefKey(fromKey);
    const toCoordinates = resolveRefKey(toKey);
    return fromCoordinates && toCoordinates
      ? makeArcCoordinates(fromCoordinates, toCoordinates, npoints)
      : [];
  }, [fromKey, npoints, toKey]);
  const routePosition = useMemo(
    () =>
      coordinates.length >= 2 ? positionAlong(coordinates, position) : null,
    [coordinates, position],
  );

  if (mode === "aircraft") {
    return (
      <MovingFlightRouteLabel
        coordinates={coordinates}
        position={position}
        offset={offset}
        size={size}
        labelPosition={labelPosition}
        animate={animate}
        icon={icon}
        iconSize={iconSize}
        className={className}
      >
        {children}
      </MovingFlightRouteLabel>
    );
  }

  if (!routePosition) return null;
  return (
    <MapMarker
      longitude={routePosition.coordinate[0]}
      latitude={routePosition.coordinate[1]}
      offset={offset}
      rotation={rotate ? routePosition.heading - 90 : 0}
      rotationAlignment="map"
    >
      <MarkerContent className="cursor-default">
        <FlightRouteLabelCard size={size} className={className}>
          {children}
        </FlightRouteLabelCard>
      </MarkerContent>
    </MapMarker>
  );
}

export type FlightNetworkRoute = {
  /** Route origin as an IATA code or [longitude, latitude]. */
  from: AirportRef;
  /** Route destination as an IATA code or [longitude, latitude]. */
  to: AirportRef;
  /**
   * Relative non-negative route weight (default: 1). Higher values produce a
   * thicker route and contribute more to the size of both connected nodes.
   */
  value?: number;
};

export type FlightNetworkProps = {
  /** Weighted origin/destination routes used to size routes and airport nodes. */
  routes: readonly FlightNetworkRoute[];
  id?: string;
  color?: string;
  highlightColor?: string;
  minRouteWidth?: number;
  maxRouteWidth?: number;
  minNodeSize?: number;
  maxNodeSize?: number;
  showLabels?: boolean;
  selectedAirport?: string | null;
  onAirportSelect?: (airport: string | null) => void;
  npoints?: number;
};

/** Weighted route network with linked-route highlighting on airport focus. */
function FlightNetwork({
  routes,
  id: propId,
  color = "#64748b",
  highlightColor = "#0f172a",
  minRouteWidth = 0.75,
  maxRouteWidth = 2.75,
  minNodeSize = 3,
  maxNodeSize = 7.5,
  showLabels = true,
  selectedAirport,
  onAirportSelect,
  npoints = 100,
}: FlightNetworkProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `flight-network-source-${id}`;
  const routeLayerId = `flight-network-routes-${id}`;
  const nodeLayerId = `flight-network-nodes-${id}`;
  const labelLayerId = `flight-network-labels-${id}`;
  const [hoveredAirport, setHoveredAirport] = useState<string | null>(null);
  const focus = hoveredAirport ?? selectedAirport ?? null;
  const routeSignature = JSON.stringify(routes);
  const networkData = useMemo(() => {
    const nodeValues = new Map<
      string,
      { coordinate: Coordinates; value: number }
    >();
    const routeFeatures: GeoJsonFeature[] = [];

    for (const route of routes) {
      const fromCoordinates = resolveRef(route.from);
      const toCoordinates = resolveRef(route.to);
      if (!fromCoordinates || !toCoordinates) continue;
      const from = routeLabel(route.from);
      const to = routeLabel(route.to);
      const value = Math.max(0, route.value ?? 1);
      routeFeatures.push({
        type: "Feature",
        properties: {
          kind: "route",
          from,
          to,
          value,
          focused: focus !== null,
          active: focus !== null && (focus === from || focus === to),
        },
        geometry: makeArcGeometry(fromCoordinates, toCoordinates, npoints),
      });
      for (const [key, coordinate] of [
        [from, fromCoordinates],
        [to, toCoordinates],
      ] as const) {
        const current = nodeValues.get(key);
        nodeValues.set(key, {
          coordinate,
          value: (current?.value ?? 0) + value,
        });
      }
    }

    const nodeFeatures: GeoJsonFeature[] = Array.from(nodeValues).map(
      ([key, node]) => ({
        type: "Feature",
        properties: {
          kind: "airport",
          key,
          label: key,
          value: node.value,
          focused: focus !== null,
          active: focus === key,
        },
        geometry: { type: "Point", coordinates: node.coordinate },
      }),
    );
    return {
      collection: {
        type: "FeatureCollection",
        features: [...routeFeatures, ...nodeFeatures],
      } satisfies GeoJsonCollection,
      maxRouteValue: Math.max(
        1,
        ...routeFeatures.map((feature) => Number(feature.properties.value)),
      ),
      maxNodeValue: Math.max(
        1,
        ...nodeFeatures.map((feature) => Number(feature.properties.value)),
      ),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSignature, focus, npoints]);
  const data = networkData.collection;
  const maxValue = networkData.maxRouteValue;
  const nodeMaxValue = networkData.maxNodeValue;
  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: routeLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "route"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "case",
            ["all", ["get", "focused"], ["get", "active"]],
            highlightColor,
            color,
          ],
          "line-opacity": [
            "case",
            ["!", ["get", "focused"]],
            0.46,
            ["get", "active"],
            0.95,
            0.08,
          ],
          "line-width": [
            "interpolate",
            ["linear"],
            ["sqrt", ["get", "value"]],
            0,
            minRouteWidth,
            Math.sqrt(maxValue),
            maxRouteWidth,
          ],
        },
      },
      {
        id: nodeLayerId,
        source: sourceId,
        type: "circle",
        filter: ["==", ["get", "kind"], "airport"],
        paint: {
          "circle-color": [
            "case",
            ["all", ["get", "focused"], ["get", "active"]],
            highlightColor,
            color,
          ],
          "circle-opacity": [
            "case",
            ["!", ["get", "focused"]],
            0.95,
            ["get", "active"],
            1,
            0.2,
          ],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["sqrt", ["get", "value"]],
            0,
            minNodeSize,
            Math.sqrt(nodeMaxValue),
            maxNodeSize,
          ],
        },
      },
      {
        id: labelLayerId,
        source: sourceId,
        type: "symbol",
        filter: ["==", ["get", "kind"], "airport"],
        layout: {
          visibility: showLabels ? "visible" : "none",
          "text-field": ["get", "label"],
          "text-size": 9.5,
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": "#0f172a",
          "text-halo-color": "#ffffff",
          "text-halo-width": 1.25,
        },
      },
    ],
    [
      color,
      highlightColor,
      labelLayerId,
      maxRouteWidth,
      maxValue,
      minNodeSize,
      minRouteWidth,
      nodeLayerId,
      nodeMaxValue,
      maxNodeSize,
      routeLayerId,
      showLabels,
      sourceId,
    ],
  );
  const { map, isLoaded } = useMap();
  useGeoJsonOverlay(sourceId, data, layers);

  useEffect(() => {
    if (!map || !isLoaded || !map.getLayer(nodeLayerId)) return;
    const onEnter = (event: MapLibreGL.MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = "pointer";
      const key = event.features?.[0]?.properties?.key;
      setHoveredAirport(typeof key === "string" ? key : null);
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = "";
      setHoveredAirport(null);
    };
    const onClick = (event: MapLibreGL.MapLayerMouseEvent) => {
      const key = event.features?.[0]?.properties?.key;
      onAirportSelect?.(typeof key === "string" ? key : null);
    };
    map.on("mouseenter", nodeLayerId, onEnter);
    map.on("mouseleave", nodeLayerId, onLeave);
    map.on("click", nodeLayerId, onClick);
    return () => {
      map.off("mouseenter", nodeLayerId, onEnter);
      map.off("mouseleave", nodeLayerId, onLeave);
      map.off("click", nodeLayerId, onClick);
    };
  }, [isLoaded, map, nodeLayerId, onAirportSelect]);

  return null;
}

export type FlightRangeBand = {
  distance: number;
  color?: string;
  opacity?: number;
};

export type FlightRangeProps = {
  origin: AirportRef;
  ranges: readonly FlightRangeBand[];
  id?: string;
  outlineWidth?: number;
  showOrigin?: boolean;
  showLabel?: boolean;
  steps?: number;
};

const EARTH_RADIUS_KM = 6371;

/**
 * Raw geodesic circle vertices with longitudes unwrapped for continuity
 * (values may exceed ±180°). The ring is open — the first point is not
 * repeated at the end.
 */
function geodesicCirclePoints(
  center: Coordinates,
  distanceKm: number,
  steps: number,
): Coordinates[] {
  const angularDistance = distanceKm / EARTH_RADIUS_KM;
  const latitude = (center[1] * Math.PI) / 180;
  const longitude = (center[0] * Math.PI) / 180;
  const coordinates: Coordinates[] = [];

  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2;
    const destinationLatitude = Math.asin(
      Math.sin(latitude) * Math.cos(angularDistance) +
        Math.cos(latitude) * Math.sin(angularDistance) * Math.cos(angle),
    );
    const destinationLongitude =
      longitude +
      Math.atan2(
        Math.sin(angle) * Math.sin(angularDistance) * Math.cos(latitude),
        Math.cos(angularDistance) -
          Math.sin(latitude) * Math.sin(destinationLatitude),
      );

    let lng = (destinationLongitude * 180) / Math.PI;
    const previous = coordinates[coordinates.length - 1];
    if (previous) {
      while (lng - previous[0] > 180) lng -= 360;
      while (lng - previous[0] < -180) lng += 360;
    } else {
      lng = normalizeLongitude(lng);
    }
    coordinates.push([lng, (destinationLatitude * 180) / Math.PI]);
  }
  return coordinates;
}

/** Sutherland–Hodgman clip of a closed ring against a vertical half-plane. */
function clipRingByLongitude(
  ring: Coordinates[],
  seam: number,
  keepWestOfSeam: boolean,
): Coordinates[] {
  const inside = (lng: number) => (keepWestOfSeam ? lng <= seam : lng >= seam);
  const clipped: Coordinates[] = [];
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    const currentInside = inside(current[0]);
    if (currentInside) clipped.push(current);
    if (currentInside !== inside(next[0]) && next[0] !== current[0]) {
      const t = (seam - current[0]) / (next[0] - current[0]);
      clipped.push([seam, current[1] + (next[1] - current[1]) * t]);
    }
  }
  return clipped;
}

function closeRing(ring: Coordinates[]): Coordinates[] {
  if (ring.length === 0) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) return ring;
  return [...ring, first];
}

/**
 * Split a ring with unwrapped longitudes into closed rings that stay within
 * the canonical [-180, 180] range, cutting at the antimeridian when needed.
 */
function splitRingAtAntimeridian(ring: Coordinates[]): Coordinates[][] {
  const longitudes = ring.map((point) => point[0]);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);
  if (maxLongitude <= 180 && minLongitude >= -180) return [closeRing(ring)];

  const seam = maxLongitude > 180 ? 180 : -180;
  const shift = seam > 0 ? -360 : 360;
  const mainRing = clipRingByLongitude(ring, seam, seam > 0);
  const overflowRing = clipRingByLongitude(ring, seam, seam < 0).map(
    (point): Coordinates => [point[0] + shift, point[1]],
  );

  const rings: Coordinates[][] = [];
  if (mainRing.length >= 3) rings.push(closeRing(mainRing));
  if (overflowRing.length >= 3) rings.push(closeRing(overflowRing));
  return rings;
}

/**
 * Build render-safe geometry for a geodesic circle: fill polygons split at
 * the antimeridian (or closed over an enclosed pole) plus an outline that
 * follows only the circle itself — never the artificial seam edges.
 */
function geodesicCircleGeometry(
  center: Coordinates,
  distanceKm: number,
  steps: number,
): {
  polygons: Coordinates[][][];
  outline: RouteGeometry;
} {
  // Just under half the circumference — an antipodal circle degenerates.
  const maxDistanceKm = Math.PI * EARTH_RADIUS_KM * 0.995;
  const distance = Math.min(distanceKm, maxDistanceKm);
  const ring = geodesicCirclePoints(center, distance, steps);
  const distanceToNorthPole =
    ((90 - center[1]) * Math.PI * EARTH_RADIUS_KM) / 180;
  const distanceToSouthPole =
    ((90 + center[1]) * Math.PI * EARTH_RADIUS_KM) / 180;
  if (distance > distanceToNorthPole && distance > distanceToSouthPole) {
    // Both poles are within range: the reachable region is the whole globe
    // minus a cap around the antipode. Build two hemispheric polygons that
    // meet along the cap's centre meridian so the cap becomes a hole.
    const capRadiusKm = Math.PI * EARTH_RADIUS_KM - distance;
    const capCenter: Coordinates = [
      normalizeLongitude(center[0] + 180),
      -center[1],
    ];
    const capRing = geodesicCirclePoints(capCenter, capRadiusKm, steps);
    const half = Math.floor(capRing.length / 2);
    const top = capRing[0];
    const bottom = capRing[half];
    const eastRing: Coordinates[] = [
      [top[0], 90],
      ...capRing.slice(0, half + 1),
      [bottom[0], -90],
      [top[0] + 180, -90],
      [top[0] + 180, 90],
    ];
    const westRing: Coordinates[] = [
      [bottom[0], -90],
      ...capRing.slice(half),
      top,
      [top[0], 90],
      [top[0] - 180, 90],
      [top[0] - 180, -90],
    ];
    return {
      polygons: [eastRing, westRing].flatMap((ring) =>
        splitRingAtAntimeridian(ring).map((part) => [part]),
      ),
      outline: coordinatesToGeometry(closeRing(capRing)),
    };
  }

  const enclosedPoleLatitude =
    distance > distanceToNorthPole
      ? 90
      : distance > distanceToSouthPole
        ? -90
        : null;

  if (enclosedPoleLatitude !== null) {
    // The circle wraps every meridian — close the region over the pole.
    const sorted = ring
      .map((point): Coordinates => [normalizeLongitude(point[0]), point[1]])
      .sort((a, b) => a[0] - b[0]);
    const edgeLatitude = (sorted[0][1] + sorted[sorted.length - 1][1]) / 2;
    const boundary: Coordinates[] = [
      [-180, edgeLatitude],
      ...sorted,
      [180, edgeLatitude],
    ];
    const polygonRing = closeRing([
      ...boundary,
      [180, enclosedPoleLatitude],
      [-180, enclosedPoleLatitude],
    ]);
    return {
      polygons: [[polygonRing]],
      outline: { type: "LineString", coordinates: boundary },
    };
  }

  return {
    polygons: splitRingAtAntimeridian(ring).map((part) => [part]),
    outline: coordinatesToGeometry(closeRing(ring)),
  };
}

/** True geodesic range bands measured in kilometres from an airport or point. */
function FlightRange({
  origin,
  ranges,
  id: propId,
  outlineWidth = 1.5,
  showOrigin = true,
  showLabel = true,
  steps = 128,
}: FlightRangeProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `flight-range-source-${id}`;
  const fillLayerId = `flight-range-fill-${id}`;
  const outlineLayerId = `flight-range-outline-${id}`;
  const originKey = normalizeRefKey(origin);
  const originCoordinates = useMemo(
    () => resolveRefKey(originKey),
    [originKey],
  );
  const rangeSignature = JSON.stringify(ranges);
  const data = useMemo<GeoJsonCollection>(() => {
    if (!originCoordinates) return EMPTY_COLLECTION;
    const sorted = [...ranges].sort((a, b) => b.distance - a.distance);
    return {
      type: "FeatureCollection",
      features: sorted.flatMap((range, index): GeoJsonFeature[] => {
        const color =
          range.color ?? ["#cbd5e1", "#94a3b8", "#475569"][index % 3];
        const circle = geodesicCircleGeometry(
          originCoordinates,
          range.distance,
          steps,
        );
        return [
          {
            type: "Feature",
            properties: {
              kind: "band",
              color,
              opacity: range.opacity ?? 0.065,
              distance: range.distance,
            },
            geometry: { type: "MultiPolygon", coordinates: circle.polygons },
          },
          {
            type: "Feature",
            properties: { kind: "outline", color, distance: range.distance },
            geometry: circle.outline,
          },
        ];
      }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originCoordinates, rangeSignature, steps]);
  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: fillLayerId,
        source: sourceId,
        type: "fill",
        filter: ["==", ["get", "kind"], "band"],
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": ["get", "opacity"],
        },
      },
      {
        id: outlineLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "outline"],
        paint: {
          "line-color": ["get", "color"],
          "line-opacity": 0.72,
          "line-width": outlineWidth,
        },
      },
    ],
    [fillLayerId, outlineLayerId, outlineWidth, sourceId],
  );
  useGeoJsonOverlay(sourceId, data, layers);

  return showOrigin && originCoordinates ? (
    <EndpointMarker refValue={origin} showLabel={showLabel} />
  ) : null;
}

export type EtopsLayerProps = {
  /** ETOPS approval in minutes of one-engine flying time: 60, 120, 180, 330… */
  etopsMinutes: number;
  /** One-engine-inoperative cruise speed in knots, still air (default: 420) */
  speedKnots?: number;
  /**
   * Diversion airports: IATA codes, [longitude, latitude] pairs, or
   * `{ name, coordinates }`. Defaults to `ETOPS_ALTERNATES`, a global spread
   * of common oceanic and polar alternates.
   */
  alternates?: readonly EtopsAlternateInput[];
  /** Route origin. With `to`, the route is checked against the limit. */
  from?: AirportRef;
  /** Route destination */
  to?: AirportRef;
  /** Count the route's own origin and destination as alternates (default: true) */
  includeEndpoints?: boolean;
  /**
   * Which coverage circles to draw: every alternate, only alternates that are
   * the nearest one somewhere on the route, or none (default: "all")
   */
  circles?: "all" | "route" | "none";
  /** Coverage circle color (default: "#0284c7") */
  color?: string;
  /** Opacity of each circle's fill (default: 0.06) */
  fillOpacity?: number;
  /** Route color where an alternate is within the limit (default: dark ink, light on a dark basemap) */
  routeColor?: string;
  /** Route and readout color beyond the limit (default: "#dc2626") */
  warningColor?: string;
  /** Route line width in px (default: 3) */
  routeWidth?: number;
  /** Draw a dot at each alternate (default: true) */
  showAlternates?: boolean;
  /** Label alternates with their code (default: true) */
  showLabels?: boolean;
  /** Show the nearest alternate when the pointer moves along the route (default: true) */
  interactive?: boolean;
  /**
   * Pin the diversion readout to a point on the route, 0 to 1. The pointer
   * overrides it while hovering.
   */
  progress?: number;
  /** Points sampled along the route (default: 256) */
  samples?: number;
  /** Vertices per coverage circle (default: 96) */
  steps?: number;
  /** Unique identifier for the layer's sources and layers */
  id?: string;
  /** Called with the route analysis whenever it changes; null when there is no route */
  onAnalysisChange?: (analysis: EtopsRouteAnalysis | null) => void;
};

function resolveEtopsAlternate(
  input: EtopsAlternateInput,
): EtopsAlternate | null {
  if (typeof input === "string") {
    const coordinates = resolveRef(input);
    return coordinates ? { name: input.toUpperCase(), coordinates } : null;
  }
  if (Array.isArray(input)) {
    return { name: routeLabel(input as Coordinates), coordinates: input };
  }
  return { name: input.name, coordinates: input.coordinates };
}

export type EtopsRouteAnalysisOptions = {
  etopsMinutes: number;
  speedKnots?: number;
  /** Defaults to `ETOPS_ALTERNATES` */
  alternates?: readonly EtopsAlternateInput[];
  /** Count the origin and destination as alternates (default: true) */
  includeEndpoints?: boolean;
  /** Points sampled along the route (default: 256) */
  samples?: number;
};

/**
 * Check a great-circle route between two airports against an ETOPS limit
 * outside React: the same analysis `EtopsLayer` draws.
 */
function analyzeEtopsRoute(
  from: AirportRef,
  to: AirportRef,
  {
    etopsMinutes,
    speedKnots = ETOPS_DEFAULT_SPEED_KNOTS,
    alternates = ETOPS_ALTERNATES,
    includeEndpoints = true,
    samples = 256,
  }: EtopsRouteAnalysisOptions,
): EtopsRouteAnalysis {
  const fromCoordinates = resolveAirport(from);
  const toCoordinates = resolveAirport(to);
  const inputs = includeEndpoints ? [...alternates, from, to] : alternates;
  const seen = new Set<string>();
  const resolved: EtopsAlternate[] = [];
  for (const input of inputs) {
    const alternate = resolveEtopsAlternate(input);
    if (!alternate || seen.has(getEtopsAlternateKey(alternate))) continue;
    seen.add(getEtopsAlternateKey(alternate));
    resolved.push(alternate);
  }
  return analyzeEtopsPath(
    sampleGreatCircle(fromCoordinates, toCoordinates, samples),
    resolved,
    { etopsMinutes, speedKnots },
  );
}

function formatDiversionMinutes(minutes: number) {
  if (!Number.isFinite(minutes)) return "–";
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  return hours > 0
    ? `${hours}h ${String(total % 60).padStart(2, "0")}m`
    : `${total} min`;
}

/**
 * ETOPS diversion areas for twin-engine aircraft: a circle around every
 * alternate airport sized by the approved one-engine flying time, plus an
 * optional route coloured where it strays beyond that time.
 */
function EtopsLayer({
  etopsMinutes,
  speedKnots = ETOPS_DEFAULT_SPEED_KNOTS,
  alternates = ETOPS_ALTERNATES,
  from,
  to,
  includeEndpoints = true,
  circles = "all",
  color = "#0284c7",
  fillOpacity = 0.06,
  routeColor: routeColorProp,
  warningColor = "#dc2626",
  routeWidth = 3,
  showAlternates = true,
  showLabels = true,
  interactive = true,
  progress,
  samples = 256,
  steps = 96,
  id: propId,
  onAnalysisChange,
}: EtopsLayerProps) {
  const routeInk = useRouteInk();
  const routeColor = routeColorProp ?? routeInk;
  const { map, isLoaded } = useMap();
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `etops-source-${id}`;
  const probeSourceId = `etops-probe-source-${id}`;
  const fillLayerId = `etops-fill-${id}`;
  const outlineLayerId = `etops-outline-${id}`;
  const routeLayerId = `etops-route-${id}`;
  const hitLayerId = `etops-route-hit-${id}`;
  const dotLayerId = `etops-alternate-${id}`;
  const probeCircleLayerId = `etops-probe-circle-${id}`;
  const probeLineLayerId = `etops-probe-line-${id}`;

  const alternatesSignature = JSON.stringify(alternates);
  const fromKey = from === undefined ? null : normalizeRefKey(from);
  const toKey = to === undefined ? null : normalizeRefKey(to);

  const resolvedAlternates = useMemo(() => {
    const list: EtopsAlternate[] = [];
    const seen = new Set<string>();
    const add = (alternate: EtopsAlternate | null) => {
      if (!alternate || seen.has(getEtopsAlternateKey(alternate))) return;
      seen.add(getEtopsAlternateKey(alternate));
      list.push(alternate);
    };
    for (const input of alternates) add(resolveEtopsAlternate(input));
    if (includeEndpoints) {
      for (const key of [fromKey, toKey]) {
        const coordinates = key ? resolveRefKey(key) : null;
        if (!key || !coordinates) continue;
        add({
          name: key.startsWith("code:")
            ? key.slice(5)
            : routeLabel(coordinates),
          coordinates,
        });
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alternatesSignature, includeEndpoints, fromKey, toKey]);

  const analysis = useMemo<EtopsRouteAnalysis | null>(() => {
    const fromCoordinates = fromKey ? resolveRefKey(fromKey) : null;
    const toCoordinates = toKey ? resolveRefKey(toKey) : null;
    if (!fromCoordinates || !toCoordinates) return null;
    return analyzeEtopsPath(
      sampleGreatCircle(fromCoordinates, toCoordinates, samples),
      resolvedAlternates,
      { etopsMinutes, speedKnots },
    );
  }, [fromKey, toKey, samples, resolvedAlternates, etopsMinutes, speedKnots]);

  const onAnalysisChangeRef = useRef(onAnalysisChange);
  useEffect(() => {
    onAnalysisChangeRef.current = onAnalysisChange;
  });
  useEffect(() => {
    // null tells the caller the route was removed.
    onAnalysisChangeRef.current?.(analysis);
  }, [analysis]);

  const radiusKm = getEtopsRadiusKm(etopsMinutes, speedKnots);
  const circleAlternates = useMemo(() => {
    if (circles === "none") return [];
    if (circles === "route" && analysis) return analysis.usedAlternates;
    return resolvedAlternates;
  }, [analysis, circles, resolvedAlternates]);

  const data = useMemo<GeoJsonCollection>(() => {
    const features: GeoJsonFeature[] = [];
    for (const alternate of circleAlternates) {
      const circle = geodesicCircleGeometry(
        alternate.coordinates,
        radiusKm,
        steps,
      );
      features.push(
        {
          type: "Feature",
          properties: { kind: "area", name: alternate.name },
          geometry: { type: "MultiPolygon", coordinates: circle.polygons },
        },
        {
          type: "Feature",
          properties: { kind: "outline", name: alternate.name },
          geometry: circle.outline,
        },
      );
    }

    if (analysis && analysis.samples.length > 1) {
      // Split the route into runs that are inside or beyond the limit. Runs
      // meet at the interpolated point where the limit is crossed, the same
      // estimate the analysis uses for its exceedance stretches.
      let run: Coordinates[] = [];
      let runWithin = analysis.samples[0].withinLimit;
      let previous = analysis.samples[0];
      const pushRun = () => {
        if (run.length < 2) return;
        features.push({
          type: "Feature",
          properties: { kind: "route", within: runWithin },
          geometry: coordinatesToGeometry(run),
        });
      };
      for (const sample of analysis.samples) {
        if (sample.withinLimit !== runWithin) {
          const t = getEtopsLimitCrossing(
            previous,
            sample,
            analysis.etopsMinutes,
          );
          const crossing: Coordinates = [
            previous.coordinates[0] +
              (sample.coordinates[0] - previous.coordinates[0]) * t,
            previous.coordinates[1] +
              (sample.coordinates[1] - previous.coordinates[1]) * t,
          ];
          run.push(crossing);
          pushRun();
          run = [crossing, sample.coordinates];
          runWithin = sample.withinLimit;
        } else {
          run.push(sample.coordinates);
        }
        previous = sample;
      }
      pushRun();
    }

    if (showAlternates) {
      const shown = circles === "route" ? circleAlternates : resolvedAlternates;
      for (const alternate of shown) {
        features.push({
          type: "Feature",
          properties: { kind: "alternate", name: alternate.name },
          geometry: {
            type: "Point",
            coordinates: [
              normalizeLongitude(alternate.coordinates[0]),
              alternate.coordinates[1],
            ],
          },
        });
      }
    }
    return { type: "FeatureCollection", features };
  }, [
    analysis,
    circleAlternates,
    circles,
    radiusKm,
    resolvedAlternates,
    showAlternates,
    steps,
  ]);

  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: fillLayerId,
        source: sourceId,
        type: "fill",
        filter: ["==", ["get", "kind"], "area"],
        // The outline layer draws each circle's edge, so antialiasing only
        // adds a faint seam where a circle is split at the antimeridian.
        paint: {
          "fill-color": color,
          "fill-opacity": fillOpacity,
          "fill-antialias": false,
        },
      },
      {
        id: outlineLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "outline"],
        paint: {
          "line-color": color,
          "line-opacity": 0.45,
          "line-width": 1,
        },
      },
      {
        id: routeLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "route"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["case", ["get", "within"], routeColor, warningColor],
          "line-width": routeWidth,
        },
      },
      {
        id: hitLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "route"],
        paint: {
          "line-color": "#000000",
          "line-opacity": 0,
          "line-width": Math.max(16, routeWidth * 4),
        },
      },
      {
        id: dotLayerId,
        source: sourceId,
        type: "circle",
        filter: ["==", ["get", "kind"], "alternate"],
        paint: {
          "circle-radius": 3,
          "circle-color": color,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.25,
        },
      },
    ],
    [
      color,
      dotLayerId,
      fillLayerId,
      fillOpacity,
      hitLayerId,
      outlineLayerId,
      routeColor,
      routeLayerId,
      routeWidth,
      sourceId,
      warningColor,
    ],
  );
  useGeoJsonOverlay(sourceId, data, layers);

  // Pointer probe: the route sample nearest the cursor.
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);
  const hasRoute = analysis !== null;
  const samplesRef = useRef(analysis?.samples ?? []);
  useEffect(() => {
    samplesRef.current = analysis?.samples ?? [];
  }, [analysis]);

  useEffect(() => {
    if (!map || !isLoaded || !interactive || !hasRoute) return;
    const onMove = (event: MapLibreGL.MapLayerMouseEvent) => {
      const cursor: Coordinates = [event.lngLat.lng, event.lngLat.lat];
      let best: EtopsRouteSample | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const sample of samplesRef.current) {
        const distance = greatCircleDistanceKm(cursor, sample.coordinates);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = sample;
        }
      }
      map.getCanvas().style.cursor = "crosshair";
      setHoverProgress(best ? best.progress : null);
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = "";
      setHoverProgress(null);
    };
    map.on("mousemove", hitLayerId, onMove);
    map.on("mouseleave", hitLayerId, onLeave);
    return () => {
      map.off("mousemove", hitLayerId, onMove);
      map.off("mouseleave", hitLayerId, onLeave);
      map.getCanvas().style.cursor = "";
      // Fall back to the pinned progress once hovering can no longer end.
      setHoverProgress(null);
    };
  }, [hasRoute, hitLayerId, interactive, isLoaded, map]);

  const probeProgress = hoverProgress ?? progress ?? null;
  const probe =
    analysis && probeProgress !== null
      ? getEtopsSampleAt(analysis, probeProgress)
      : null;

  const probeData = useMemo<GeoJsonCollection>(() => {
    if (!probe?.nearest) return EMPTY_COLLECTION;
    const circle = geodesicCircleGeometry(
      probe.nearest.coordinates,
      radiusKm,
      steps,
    );
    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { kind: "active" },
          geometry: circle.outline,
        },
        {
          type: "Feature",
          properties: { kind: "connector" },
          geometry: coordinatesToGeometry(
            sampleGreatCircle(probe.coordinates, probe.nearest.coordinates, 48),
          ),
        },
      ],
    };
  }, [probe, radiusKm, steps]);

  const probeColor = probe?.withinLimit === false ? warningColor : routeColor;
  const probeLayers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: probeCircleLayerId,
        source: probeSourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "active"],
        paint: { "line-color": color, "line-width": 2, "line-opacity": 0.9 },
      },
      {
        id: probeLineLayerId,
        source: probeSourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "connector"],
        layout: { "line-cap": "round" },
        paint: {
          "line-color": probeColor,
          "line-width": 1.75,
          "line-dasharray": [2, 1.5],
        },
      },
    ],
    [color, probeCircleLayerId, probeColor, probeLineLayerId, probeSourceId],
  );
  useGeoJsonOverlay(probeSourceId, probeData, probeLayers);

  const labelled =
    showAlternates && showLabels
      ? circles === "route" || analysis
        ? (analysis?.usedAlternates ?? circleAlternates)
        : resolvedAlternates
      : [];

  return (
    <>
      {labelled.map((alternate) => (
        <MapMarker
          key={getEtopsAlternateKey(alternate)}
          longitude={normalizeLongitude(alternate.coordinates[0])}
          latitude={alternate.coordinates[1]}
        >
          <MarkerContent className="pointer-events-none">
            <MarkerLabel
              position="bottom"
              className="mt-1.5 font-mono text-[9px] tracking-wide text-slate-600"
            >
              {alternate.name}
            </MarkerLabel>
          </MarkerContent>
        </MapMarker>
      ))}
      {probe?.nearest ? (
        <MapMarker
          longitude={normalizeLongitude(probe.coordinates[0])}
          latitude={probe.coordinates[1]}
        >
          <MarkerContent className="pointer-events-none">
            <div
              className="size-3 rounded-full border-2 border-white shadow-md"
              style={{ backgroundColor: probeColor }}
            />
            <MarkerLabel
              position="top"
              className="rounded-md border border-black/10 bg-white/95 px-2 py-1 font-mono text-[10px] text-slate-700 shadow-sm"
            >
              <span className="font-semibold text-slate-950">
                {probe.nearest.name}
              </span>{" "}
              · {formatDiversionMinutes(probe.diversionMinutes)} ·{" "}
              {Math.round(probe.diversionKm).toLocaleString("en-US")} km
              {probe.withinLimit ? null : (
                <span className="font-semibold" style={{ color: warningColor }}>
                  {" "}
                  · over {etopsMinutes} min
                </span>
              )}
            </MarkerLabel>
          </MarkerContent>
        </MapMarker>
      ) : null}
    </>
  );
}

export type AirspaceAvoidanceLayerProps = {
  /** Route origin */
  from: AirportRef;
  /** Route destination */
  to: AirportRef;
  /**
   * Closed airspace: built-in zone ids ("russia", "ukraine", "belarus",
   * "north-korea", "iran"), `AirspaceZone` objects, or GeoJSON Polygons,
   * MultiPolygons, Features and FeatureCollections
   * (default: ["russia", "ukraine", "belarus"]).
   */
  zones?: readonly AirspaceZoneInput[];
  /** How far each corner of the detour is moved outward from its border vertex, in km (default: 25) */
  marginKm?: number;
  /** Cruise speed in still air, in knots, for the extra time (default: 480) */
  cruiseSpeedKnots?: number;
  /** Fuel burn in kg per hour, for the extra fuel (default: 6000) */
  fuelBurnKgPerHour?: number;
  /** Draw the ideal great circle as a dashed line (default: true) */
  showGreatCircle?: boolean;
  /** Fill the closed zones (default: true) */
  showZones?: boolean;
  /** Label each closed zone with its name (default: true) */
  showZoneLabels?: boolean;
  /** Mark the corners the detour bends around (default: true) */
  showWaypoints?: boolean;
  /** Show the extra distance, time and fuel on the detour (default: true) */
  showSummary?: boolean;
  /** Detour color (default: dark ink, light on a dark basemap) */
  routeColor?: string;
  /** Great-circle color (default: "#64748b") */
  greatCircleColor?: string;
  /** Closed-zone color (default: "#dc2626") */
  zoneColor?: string;
  /** Fill opacity of zones the great circle crosses (default: 0.16) */
  zoneOpacity?: number;
  /** Detour line width in px (default: 3) */
  routeWidth?: number;
  /** Unique identifier for the layer's sources and layers */
  id?: string;
  /** Called with the analysis whenever it changes; null when the route cannot be resolved */
  onAnalysisChange?: (analysis: AirspaceAvoidanceAnalysis | null) => void;
};

const AIRSPACE_SOURCE_OPTIONS = { buffer: 0 } as const;

const DEFAULT_AIRSPACE_ZONES: readonly AirspaceZoneInput[] = [
  "russia",
  "ukraine",
  "belarus",
];

export type AirspaceAvoidanceAnalysisOptions = {
  /** Defaults to ["russia", "ukraine", "belarus"] */
  zones?: readonly AirspaceZoneInput[];
  marginKm?: number;
  cruiseSpeedKnots?: number;
  fuelBurnKgPerHour?: number;
};

/**
 * The detour around closed airspace between two airports, outside React:
 * the same analysis `AirspaceAvoidanceLayer` draws.
 */
function analyzeAirspaceAvoidance(
  from: AirportRef,
  to: AirportRef,
  {
    zones = DEFAULT_AIRSPACE_ZONES,
    ...options
  }: AirspaceAvoidanceAnalysisOptions = {},
): AirspaceAvoidanceAnalysis {
  return findAirspaceAvoidanceRoute(
    resolveAirport(from),
    resolveAirport(to),
    resolveAirspaceZones(zones),
    options,
  );
}

/**
 * A zone's border as lines, leaving out edges that run along the
 * antimeridian, where a dataset cuts a country such as Russia in two.
 */
function airspaceOutline(ring: Coordinates[]): Coordinates[][] {
  const closed = closeRing(ring);
  const runs: Coordinates[][] = [[]];
  for (let index = 0; index < closed.length; index += 1) {
    const point = closed[index];
    const previous = closed[index - 1];
    if (
      previous &&
      Math.abs(previous[0]) === 180 &&
      Math.abs(point[0]) === 180
    ) {
      runs.push([]);
    }
    runs[runs.length - 1].push(point);
  }
  return runs.filter((run) => run.length >= 2);
}

function formatKilometres(km: number) {
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

function formatFuelKg(kg: number) {
  return kg >= 1000
    ? `${(kg / 1000).toFixed(1)} t`
    : `${Math.round(kg).toLocaleString("en-US")} kg`;
}

/**
 * Closed airspace and the detour around it: the ideal great circle as a
 * dashed line, the shortest route that stays out of every closed zone as a
 * solid one, the zones as translucent polygons, and the extra distance, time
 * and fuel.
 */
function AirspaceAvoidanceLayer({
  from,
  to,
  zones = DEFAULT_AIRSPACE_ZONES,
  marginKm = AIRSPACE_DEFAULT_MARGIN_KM,
  cruiseSpeedKnots = AIRSPACE_DEFAULT_CRUISE_KNOTS,
  fuelBurnKgPerHour = AIRSPACE_DEFAULT_FUEL_BURN_KG_PER_HOUR,
  showGreatCircle = true,
  showZones = true,
  showZoneLabels = true,
  showWaypoints = true,
  showSummary = true,
  routeColor: routeColorProp,
  greatCircleColor = "#64748b",
  zoneColor = "#dc2626",
  zoneOpacity = 0.16,
  routeWidth = 3,
  id: propId,
  onAnalysisChange,
}: AirspaceAvoidanceLayerProps) {
  const routeInk = useRouteInk();
  const routeColor = routeColorProp ?? routeInk;
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `airspace-source-${id}`;
  const zoneFillLayerId = `airspace-zone-fill-${id}`;
  const zoneOutlineLayerId = `airspace-zone-outline-${id}`;
  const greatCircleLayerId = `airspace-great-circle-${id}`;
  const routeLayerId = `airspace-route-${id}`;
  const waypointLayerId = `airspace-waypoint-${id}`;

  const zonesSignature = JSON.stringify(zones);
  const resolvedZones = useMemo(
    () => resolveAirspaceZones(zones),
    // Inline arrays are compared by content, not identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [zonesSignature],
  );
  const fromKey = normalizeRefKey(from);
  const toKey = normalizeRefKey(to);

  const analysis = useMemo<AirspaceAvoidanceAnalysis | null>(() => {
    const fromCoordinates = resolveRefKey(fromKey);
    const toCoordinates = resolveRefKey(toKey);
    if (!fromCoordinates || !toCoordinates) return null;
    return findAirspaceAvoidanceRoute(
      fromCoordinates,
      toCoordinates,
      resolvedZones,
      { marginKm, cruiseSpeedKnots, fuelBurnKgPerHour },
    );
  }, [
    cruiseSpeedKnots,
    fromKey,
    fuelBurnKgPerHour,
    marginKm,
    resolvedZones,
    toKey,
  ]);

  const onAnalysisChangeRef = useRef(onAnalysisChange);
  useEffect(() => {
    onAnalysisChangeRef.current = onAnalysisChange;
  });
  useEffect(() => {
    onAnalysisChangeRef.current?.(analysis);
  }, [analysis]);

  const data = useMemo<GeoJsonCollection>(() => {
    const features: GeoJsonFeature[] = [];
    const blockedIds = new Set(analysis?.blockedBy.map((zone) => zone.id));
    const ignoredIds = new Set(analysis?.ignoredZones.map((zone) => zone.id));

    if (showZones) {
      for (const zone of resolvedZones) {
        if (ignoredIds.has(zone.id)) continue;
        const blocked = blockedIds.has(zone.id);
        for (const ring of getAirspaceZoneRings(zone)) {
          for (const part of splitRingAtAntimeridian(ring)) {
            features.push({
              type: "Feature",
              properties: { kind: "zone", name: zone.name, blocked },
              geometry: { type: "Polygon", coordinates: [part] },
            });
          }
          for (const run of airspaceOutline(ring)) {
            features.push({
              type: "Feature",
              properties: { kind: "zone-outline", name: zone.name, blocked },
              geometry: coordinatesToGeometry(run),
            });
          }
        }
      }
    }

    if (analysis) {
      const detoured = analysis.waypoints.length > 2;
      if (showGreatCircle && (detoured || !analysis.feasible)) {
        features.push({
          type: "Feature",
          properties: { kind: "great-circle" },
          geometry: coordinatesToGeometry(analysis.greatCirclePath),
        });
      }
      if (analysis.feasible) {
        features.push({
          type: "Feature",
          properties: { kind: "route" },
          geometry: coordinatesToGeometry(analysis.path),
        });
      }
      if (showWaypoints) {
        for (const waypoint of analysis.waypoints.slice(1, -1)) {
          features.push({
            type: "Feature",
            properties: { kind: "waypoint" },
            geometry: {
              type: "Point",
              coordinates: [normalizeLongitude(waypoint[0]), waypoint[1]],
            },
          });
        }
      }
    }
    return { type: "FeatureCollection", features };
  }, [analysis, resolvedZones, showGreatCircle, showWaypoints, showZones]);

  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: zoneFillLayerId,
        source: sourceId,
        type: "fill",
        filter: ["==", ["get", "kind"], "zone"],
        // The outline layer draws the border, so antialiasing would only add
        // a faint seam where a zone is cut at the antimeridian.
        paint: {
          "fill-color": zoneColor,
          "fill-opacity": [
            "case",
            ["get", "blocked"],
            zoneOpacity,
            zoneOpacity * 0.5,
          ],
          "fill-antialias": false,
        },
      },
      {
        id: zoneOutlineLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "zone-outline"],
        layout: { "line-join": "round" },
        paint: {
          "line-color": zoneColor,
          "line-opacity": ["case", ["get", "blocked"], 0.7, 0.35],
          "line-width": 1,
        },
      },
      {
        id: greatCircleLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "great-circle"],
        layout: { "line-cap": "round" },
        paint: {
          "line-color": greatCircleColor,
          "line-width": Math.max(1.5, routeWidth * 0.6),
          "line-dasharray": [2, 2],
        },
      },
      {
        id: routeLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "route"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": routeColor, "line-width": routeWidth },
      },
      {
        id: waypointLayerId,
        source: sourceId,
        type: "circle",
        filter: ["==", ["get", "kind"], "waypoint"],
        paint: {
          "circle-radius": 3.5,
          "circle-color": "#ffffff",
          "circle-stroke-color": routeColor,
          "circle-stroke-width": 1.75,
        },
      },
    ],
    [
      greatCircleColor,
      greatCircleLayerId,
      routeColor,
      routeLayerId,
      routeWidth,
      sourceId,
      waypointLayerId,
      zoneColor,
      zoneFillLayerId,
      zoneOpacity,
      zoneOutlineLayerId,
    ],
  );
  useGeoJsonOverlay(sourceId, data, layers, AIRSPACE_SOURCE_OPTIONS);

  const labelledZones =
    showZones && showZoneLabels
      ? resolvedZones.filter(
          (zone) =>
            !analysis?.ignoredZones.some((ignored) => ignored.id === zone.id),
        )
      : [];
  const summaryPoint =
    showSummary && analysis && analysis.feasible
      ? analysis.path[Math.floor(analysis.path.length / 2)]
      : null;

  return (
    <>
      {labelledZones.map((zone) => {
        const [longitude, latitude] = getAirspaceZoneLabelPoint(zone);
        return (
          <MapMarker
            key={zone.id}
            longitude={normalizeLongitude(longitude)}
            latitude={latitude}
          >
            <MarkerContent className="pointer-events-none">
              <span
                className="font-mono text-[9px] font-semibold tracking-[0.12em] whitespace-nowrap uppercase opacity-80"
                style={{ color: zoneColor }}
              >
                {zone.name}
              </span>
            </MarkerContent>
          </MapMarker>
        );
      })}
      {summaryPoint && analysis ? (
        <MapMarker
          longitude={normalizeLongitude(summaryPoint[0])}
          latitude={summaryPoint[1]}
        >
          <MarkerContent className="pointer-events-none">
            <MarkerLabel
              position="top"
              className="rounded-md border border-black/10 bg-white/95 px-2 py-1 font-mono text-[10px] text-slate-700 shadow-sm"
            >
              {analysis.waypoints.length > 2 ? (
                <>
                  <span className="font-semibold text-slate-950">
                    +{formatKilometres(analysis.extraKm)}
                  </span>{" "}
                  · +{formatAirspaceMinutes(analysis.extraMinutes)} · +
                  {formatFuelKg(analysis.extraFuelKg)} fuel
                </>
              ) : (
                <span className="font-semibold text-slate-950">
                  Great circle is clear
                </span>
              )}
            </MarkerLabel>
          </MarkerContent>
        </MapMarker>
      ) : null}
    </>
  );
}

export type AircraftTrailPosition = {
  longitude: number;
  latitude: number;
  timestamp?: number | string;
  /** Altitude value used by `altitudeColorStops` (typically feet). */
  altitude?: number;
};

export type AircraftTrailAltitudeColorStop = {
  altitude: number;
  color: string;
};

export type AircraftTrailProps = {
  positions: readonly AircraftTrailPosition[];
  /** Optional destination used to generate a dashed great-circle continuation. */
  to?: AirportRef;
  /**
   * Explicit future route positions. When provided, these take precedence over
   * the generated `to` route and are connected to the latest observed point.
   */
  plannedPositions?: readonly AircraftTrailPosition[];
  id?: string;
  color?: string;
  /**
   * Maps recorded position altitudes to a smooth route gradient. Stops are
   * sorted by altitude; missing altitude samples are interpolated from their
   * nearest known neighbours.
   */
  altitudeColorStops?: readonly AircraftTrailAltitudeColorStop[];
  width?: number;
  startOpacity?: number;
  endOpacity?: number;
  /** Adds a soft halo beneath the recorded track (default: true). */
  showGlow?: boolean;
  showAircraft?: boolean;
  icon?: ReactNode;
  iconSize?: number;
  plannedColor?: string;
  plannedWidth?: number;
  plannedOpacity?: number;
  plannedDashArray?: readonly [number, number];
  /** Lateral bend for an automatically generated destination route. */
  plannedCurvature?: number;
  npoints?: number;
};

const DEFAULT_AIRCRAFT_TRAIL_DASH_ARRAY = [2, 2] as const;

function coordinateDistance(a: Coordinates, b: Coordinates) {
  const toRadians = Math.PI / 180;
  const latitudeA = a[1] * toRadians;
  const latitudeB = b[1] * toRadians;
  const latitudeDelta = (b[1] - a[1]) * toRadians;
  const longitudeDelta = (b[0] - a[0]) * toRadians;
  const sinLatitude = Math.sin(latitudeDelta / 2);
  const sinLongitude = Math.sin(longitudeDelta / 2);
  const haversine =
    sinLatitude * sinLatitude +
    Math.cos(latitudeA) * Math.cos(latitudeB) * sinLongitude * sinLongitude;
  const safeHaversine = clamp(haversine);
  return 2 * Math.atan2(Math.sqrt(safeHaversine), Math.sqrt(1 - safeHaversine));
}

function pathProgressValues(coordinates: readonly Coordinates[]) {
  if (coordinates.length <= 1) return coordinates.map(() => 0);
  const progress = new Array<number>(coordinates.length).fill(0);
  let totalDistance = 0;
  for (let index = 1; index < coordinates.length; index += 1) {
    totalDistance += coordinateDistance(
      coordinates[index - 1],
      coordinates[index],
    );
    progress[index] = totalDistance;
  }
  if (totalDistance <= Number.EPSILON) {
    return progress.map((_, index) => index / (coordinates.length - 1));
  }
  for (let index = 1; index < progress.length; index += 1) {
    progress[index] /= totalDistance;
  }
  return progress;
}

function curvePlannedCoordinates(
  coordinates: readonly Coordinates[],
  curvature: number,
): Coordinates[] {
  if (coordinates.length < 3 || Math.abs(curvature) <= Number.EPSILON) {
    return [...coordinates];
  }

  const start = coordinates[0];
  const end = coordinates[coordinates.length - 1];
  const referenceLatitude = ((start[1] + end[1]) / 2) * (Math.PI / 180);
  const longitudeScale = Math.max(0.15, Math.cos(referenceLatitude));
  const deltaX = (end[0] - start[0]) * longitudeScale;
  const deltaY = end[1] - start[1];
  const distance = Math.hypot(deltaX, deltaY);
  if (distance <= Number.EPSILON) return [...coordinates];

  const normalX = -deltaY / distance;
  const normalY = deltaX / distance;
  const bend = clamp(curvature, -0.5, 0.5);
  const progress = pathProgressValues(coordinates);
  return coordinates.map((coordinate, index) => {
    if (index === 0 || index === coordinates.length - 1) return coordinate;
    const offset = distance * bend * Math.sin(Math.PI * progress[index]);
    const pointLongitudeScale = Math.max(
      0.15,
      Math.cos(coordinate[1] * (Math.PI / 180)),
    );
    return [
      coordinate[0] + (normalX * offset) / pointLongitudeScale,
      coordinate[1] + normalY * offset,
    ];
  });
}

function resolveTrailAltitudes(
  positions: readonly AircraftTrailPosition[],
  progress: readonly number[],
) {
  const knownIndexes: number[] = [];
  for (let index = 0; index < positions.length; index += 1) {
    if (Number.isFinite(positions[index].altitude)) knownIndexes.push(index);
  }
  if (knownIndexes.length === 0) return null;

  const resolved = new Array<number>(positions.length);
  let nextKnownPointer = 0;
  for (let index = 0; index < positions.length; index += 1) {
    const altitude = positions[index].altitude;
    if (Number.isFinite(altitude)) {
      resolved[index] = altitude as number;
      if (knownIndexes[nextKnownPointer] === index) nextKnownPointer += 1;
      continue;
    }

    const previousIndex = knownIndexes[Math.max(0, nextKnownPointer - 1)];
    const nextIndex =
      knownIndexes[Math.min(knownIndexes.length - 1, nextKnownPointer)];
    if (previousIndex === nextIndex || index < previousIndex) {
      resolved[index] = positions[nextIndex].altitude as number;
      continue;
    }
    if (index > nextIndex) {
      resolved[index] = positions[previousIndex].altitude as number;
      continue;
    }

    const span = progress[nextIndex] - progress[previousIndex];
    const ratio =
      span > Number.EPSILON
        ? (progress[index] - progress[previousIndex]) / span
        : (index - previousIndex) / (nextIndex - previousIndex);
    const previousAltitude = positions[previousIndex].altitude as number;
    const nextAltitude = positions[nextIndex].altitude as number;
    resolved[index] =
      previousAltitude + (nextAltitude - previousAltitude) * clamp(ratio);
  }
  return resolved;
}

function altitudeColorExpression(
  altitude: number,
  stops: readonly AircraftTrailAltitudeColorStop[],
): unknown {
  if (stops.length === 1) return stops[0].color;
  const expression: unknown[] = ["interpolate", ["linear"], altitude];
  for (const stop of stops) expression.push(stop.altitude, stop.color);
  return expression;
}

function colorOpacityExpression(color: unknown, opacity: number) {
  return [
    "rgba",
    ["at", 0, ["to-rgba", color]],
    ["at", 1, ["to-rgba", color]],
    ["at", 2, ["to-rgba", color]],
    clamp(opacity),
  ];
}

function normalizeAltitudeColorStops(
  colorStops: readonly AircraftTrailAltitudeColorStop[],
) {
  const validStops = [...colorStops]
    .filter(
      (stop) => Number.isFinite(stop.altitude) && stop.color.trim().length > 0,
    )
    .sort((a, b) => a.altitude - b.altitude);
  const sortedStops: AircraftTrailAltitudeColorStop[] = [];
  for (const stop of validStops) {
    const previous = sortedStops[sortedStops.length - 1];
    if (previous?.altitude === stop.altitude) {
      previous.color = stop.color;
    } else {
      sortedStops.push({ ...stop });
    }
  }
  return sortedStops;
}

function makeAltitudeTrailGradient(
  positions: readonly AircraftTrailPosition[],
  coordinates: readonly Coordinates[],
  colorStops: readonly AircraftTrailAltitudeColorStop[],
  startOpacity: number,
  endOpacity: number,
): unknown[] | null {
  if (positions.length < 2 || positions.length !== coordinates.length)
    return null;
  const sortedStops = normalizeAltitudeColorStops(colorStops);
  if (sortedStops.length === 0) return null;

  const progress = pathProgressValues(coordinates);
  const altitudes = resolveTrailAltitudes(positions, progress);
  if (!altitudes) return null;

  const samples: { progress: number; color: unknown }[] = [];
  for (let index = 0; index < positions.length; index += 1) {
    const sampleProgress = clamp(progress[index]);
    const opacity =
      clamp(startOpacity) +
      (clamp(endOpacity) - clamp(startOpacity)) * sampleProgress;
    const color = colorOpacityExpression(
      altitudeColorExpression(altitudes[index], sortedStops),
      opacity,
    );
    const previous = samples[samples.length - 1];
    if (previous && sampleProgress <= previous.progress + Number.EPSILON) {
      previous.color = color;
    } else {
      samples.push({ progress: sampleProgress, color });
    }
  }
  if (samples.length < 2) return null;
  samples[0].progress = 0;
  samples[samples.length - 1].progress = 1;

  const gradient: unknown[] = ["interpolate", ["linear"], ["line-progress"]];
  for (const sample of samples) gradient.push(sample.progress, sample.color);
  return gradient;
}

/** Renders the actual recorded aircraft path with a recent-position emphasis. */
function AircraftTrail({
  positions,
  to,
  plannedPositions,
  id: propId,
  color = "#0f172a",
  altitudeColorStops,
  width = 2.5,
  startOpacity = 0.04,
  endOpacity = 1,
  showGlow = true,
  showAircraft = true,
  icon,
  iconSize = 24,
  plannedColor,
  plannedWidth,
  plannedOpacity = 0.62,
  plannedDashArray = DEFAULT_AIRCRAFT_TRAIL_DASH_ARRAY,
  plannedCurvature = 0.14,
  npoints = 72,
}: AircraftTrailProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `aircraft-trail-source-${id}`;
  const glowLayerId = `aircraft-trail-glow-${id}`;
  const layerId = `aircraft-trail-layer-${id}`;
  const plannedSourceId = `aircraft-trail-planned-source-${id}`;
  const plannedLayerId = `aircraft-trail-planned-layer-${id}`;
  const signature = JSON.stringify(positions);
  const altitudeColorStopsSignature = JSON.stringify(altitudeColorStops ?? []);
  const plannedSignature = JSON.stringify(plannedPositions ?? []);
  const toKey = to ? normalizeRefKey(to) : null;
  const coordinates = useMemo<Coordinates[]>(
    () => positions.map((point) => [point.longitude, point.latitude]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );
  const data = useMemo<GeoJsonCollection>(
    () => ({
      type: "FeatureCollection",
      features:
        coordinates.length >= 2
          ? [
              {
                type: "Feature",
                properties: {},
                geometry: coordinatesToGeometry(coordinates),
              },
            ]
          : [],
    }),
    [coordinates],
  );
  const transparentColor = colorWithAlpha(color, clamp(startOpacity));
  const glowStartColor = colorWithAlpha(color, 0);
  const glowEndColor = colorWithAlpha(color, 0.2);
  const altitudeGradients = useMemo(() => {
    if (!altitudeColorStops || altitudeColorStops.length === 0) return null;
    return {
      trail: makeAltitudeTrailGradient(
        positions,
        coordinates,
        altitudeColorStops,
        startOpacity,
        endOpacity,
      ),
      glow: makeAltitudeTrailGradient(
        positions,
        coordinates,
        altitudeColorStops,
        0,
        0.2,
      ),
    };
    // Value signatures intentionally avoid recalculating for equivalent arrays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    altitudeColorStopsSignature,
    coordinates,
    endOpacity,
    signature,
    startOpacity,
  ]);
  const hasAltitudeGradient = Boolean(altitudeGradients?.trail);
  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: glowLayerId,
        source: sourceId,
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-width": width + 5,
          "line-gradient": altitudeGradients?.glow ?? [
            "interpolate",
            ["linear"],
            ["line-progress"],
            0,
            glowStartColor,
            1,
            glowEndColor,
          ],
          "line-opacity": showGlow ? 1 : 0,
          "line-blur": 3,
        },
      },
      {
        id: layerId,
        source: sourceId,
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-width": width,
          "line-gradient": altitudeGradients?.trail ?? [
            "interpolate",
            ["linear"],
            ["line-progress"],
            0,
            transparentColor,
            1,
            color,
          ],
          "line-opacity": hasAltitudeGradient ? 1 : endOpacity,
        },
      },
    ],
    [
      color,
      altitudeGradients,
      endOpacity,
      glowEndColor,
      glowLayerId,
      glowStartColor,
      layerId,
      hasAltitudeGradient,
      showGlow,
      sourceId,
      transparentColor,
      width,
    ],
  );
  useGeoJsonOverlay(sourceId, data, layers, { lineMetrics: true });

  const latestPosition = coordinates[coordinates.length - 1];
  const plannedCoordinates = useMemo<Coordinates[]>(() => {
    if (!latestPosition) return [];

    if (plannedPositions && plannedPositions.length > 0) {
      const futureCoordinates = plannedPositions.map(
        (point): Coordinates => [point.longitude, point.latitude],
      );
      // Accept paths touching the latest position at either end. A reversed
      // path (destination → latest position) keeps the dash phase anchored at
      // the fixed destination, so the dashes stay visually static while the
      // aircraft advances.
      const touchesLatestPosition = (coordinate: Coordinates) =>
        Math.abs(coordinate[0] - latestPosition[0]) < 0.000001 &&
        Math.abs(coordinate[1] - latestPosition[1]) < 0.000001;
      return touchesLatestPosition(futureCoordinates[0]) ||
        touchesLatestPosition(futureCoordinates[futureCoordinates.length - 1])
        ? futureCoordinates
        : [latestPosition, ...futureCoordinates];
    }

    if (!toKey) return [];
    const destination = resolveRefKey(toKey);
    return destination
      ? curvePlannedCoordinates(
          makeArcCoordinates(latestPosition, destination, npoints),
          plannedCurvature,
        )
      : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestPosition, npoints, plannedCurvature, plannedSignature, toKey]);
  const plannedData = useMemo<GeoJsonCollection>(
    () => ({
      type: "FeatureCollection",
      features:
        plannedCoordinates.length >= 2
          ? [
              {
                type: "Feature",
                properties: {},
                geometry: coordinatesToGeometry(plannedCoordinates),
              },
            ]
          : [],
    }),
    [plannedCoordinates],
  );
  const resolvedPlannedColor = plannedColor ?? color;
  const resolvedPlannedWidth = plannedWidth ?? Math.max(1, width * 0.82);
  const plannedLayers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: plannedLayerId,
        source: plannedSourceId,
        type: "line",
        layout: { "line-cap": "butt", "line-join": "round" },
        paint: {
          "line-color": resolvedPlannedColor,
          "line-width": resolvedPlannedWidth,
          "line-opacity": clamp(plannedOpacity),
          "line-dasharray": [plannedDashArray[0], plannedDashArray[1]],
        },
      },
    ],
    [
      plannedDashArray,
      plannedLayerId,
      plannedOpacity,
      plannedSourceId,
      resolvedPlannedColor,
      resolvedPlannedWidth,
    ],
  );
  useGeoJsonOverlay(plannedSourceId, plannedData, plannedLayers);

  const mapBearing = useMapBearing();
  const heading = useMemo(() => {
    if (coordinates.length < 2) return 0;
    return bearing(
      coordinates[coordinates.length - 2],
      coordinates[coordinates.length - 1],
    );
  }, [coordinates]);
  if (!showAircraft || !latestPosition) return null;
  return (
    <MapMarker longitude={latestPosition[0]} latitude={latestPosition[1]}>
      <MarkerContent>
        <div
          className="text-slate-950 drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)]"
          style={{ transform: `rotate(${heading - mapBearing}deg)` }}
        >
          {icon ?? <PlaneGlyph size={iconSize} />}
        </div>
      </MarkerContent>
    </MapMarker>
  );
}

const FLIGHT_FLOW_AIRCRAFT_IMAGE_SIZE = 32;
const FLIGHT_FLOW_AIRCRAFT_IMAGE_PIXEL_RATIO = 3;

function makeFlightFlowAircraftImage(color: string) {
  const canvas = document.createElement("canvas");
  const canvasSize =
    FLIGHT_FLOW_AIRCRAFT_IMAGE_SIZE * FLIGHT_FLOW_AIRCRAFT_IMAGE_PIXEL_RATIO;
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const context = canvas.getContext("2d");
  if (!context) return new ImageData(canvasSize, canvasSize);

  const path = new Path2D(
    "M12 2.5c.75 0 1.35.6 1.35 1.35v5.1l6.1 3.65v1.75l-6.1-1.85v4.2l2.1 1.55v1.35L12 18.7l-3.45.9v-1.35l2.1-1.55v-4.2l-6.1 1.85V12.6l6.1-3.65v-5.1c0-.75.6-1.35 1.35-1.35Z",
  );
  context.scale(canvasSize / 24, canvasSize / 24);
  context.lineJoin = "round";
  context.shadowColor = "rgba(15, 23, 42, 0.38)";
  context.shadowBlur = 1.4;
  context.shadowOffsetY = 0.6;
  context.strokeStyle = "rgba(255, 255, 255, 0.96)";
  context.lineWidth = 1.25;
  context.stroke(path);
  context.fillStyle = color;
  context.fill(path);
  return context.getImageData(0, 0, canvasSize, canvasSize);
}

export type FlightFlowRoute = FlightNetworkRoute & {
  /** Exact aircraft count for this route; overrides weighted distribution. */
  aircraftCount?: number;
};

export type FlightFlowProps = {
  routes: readonly FlightFlowRoute[];
  id?: string;
  /** Aircraft icon color. */
  color?: string;
  /** Whether to show the optional guide routes beneath the aircraft. */
  showRoutes?: boolean;
  routeColor?: string;
  routeOpacity?: number;
  routeWidth?: number;
  /** Animate aircraft along each route; false keeps them evenly distributed. */
  animate?: boolean;
  /** Approximate total aircraft count distributed by route value. */
  aircraftCount?: number;
  /** Aircraft icon size in pixels. */
  aircraftSize?: number;
  /** @deprecated Use `aircraftCount` instead. */
  particleCount?: number;
  /** @deprecated Use `aircraftSize` instead. */
  particleSize?: number;
  /** @deprecated Particle tails are no longer rendered. */
  tailLength?: number;
  duration?: number;
  npoints?: number;
};

/** Renders weighted aircraft traffic in animated or static mode. */
function FlightFlow({
  routes,
  id: propId,
  color = "#f59e0b",
  showRoutes = false,
  routeColor = "#94a3b8",
  routeOpacity = 0.16,
  routeWidth = 1,
  animate = true,
  aircraftCount,
  aircraftSize,
  particleCount,
  particleSize,
  duration = 12000,
  npoints = 100,
}: FlightFlowProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const routeSourceId = `flight-flow-routes-source-${id}`;
  const routeLayerId = `flight-flow-routes-layer-${id}`;
  const aircraftSourceId = `flight-flow-aircraft-source-${id}`;
  const aircraftLayerId = `flight-flow-aircraft-layer-${id}`;
  const aircraftImageId = `flight-flow-aircraft-image-${id}`;
  const resolvedAircraftCount = Math.round(
    clamp(aircraftCount ?? particleCount ?? 24, 1, 200),
  );
  const resolvedAircraftSize = clamp(
    aircraftSize ?? (particleSize ? particleSize * 7 : 18),
    8,
    48,
  );
  const signature = JSON.stringify(routes);
  const samples = useMemo(() => {
    const resolved: {
      coordinates: Coordinates[];
      value: number;
      aircraftCount: number | null;
    }[] = [];
    for (const route of routes) {
      const from = resolveRef(route.from);
      const to = resolveRef(route.to);
      if (!from || !to) continue;
      resolved.push({
        coordinates: makeArcCoordinates(from, to, npoints),
        value: Math.max(0, route.value ?? 1),
        aircraftCount: Number.isFinite(route.aircraftCount)
          ? Math.round(clamp(route.aircraftCount ?? 0, 0, 200))
          : null,
      });
    }
    return resolved;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, npoints]);
  const maxSampleValue = useMemo(
    () => Math.max(1, ...samples.map((sample) => sample.value)),
    [samples],
  );
  const routeData = useMemo<GeoJsonCollection>(
    () => ({
      type: "FeatureCollection",
      features: samples.map((sample) => ({
        type: "Feature",
        properties: { value: sample.value },
        geometry: coordinatesToGeometry(sample.coordinates),
      })),
    }),
    [samples],
  );
  const routeLayers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: routeLayerId,
        source: routeSourceId,
        type: "line",
        layout: { "line-cap": "round" },
        paint: {
          "line-color": routeColor,
          "line-opacity": showRoutes ? routeOpacity : 0,
          "line-width": [
            "interpolate",
            ["linear"],
            ["sqrt", ["get", "value"]],
            0,
            routeWidth * 0.65,
            Math.sqrt(maxSampleValue),
            routeWidth * 1.35,
          ],
        },
      },
    ],
    [
      maxSampleValue,
      routeLayerId,
      routeColor,
      routeOpacity,
      routeSourceId,
      routeWidth,
      showRoutes,
    ],
  );
  useGeoJsonOverlay(routeSourceId, routeData, routeLayers);

  const trafficSamples = useMemo(() => {
    let totalWeight = 0;
    for (const sample of samples) {
      if (sample.aircraftCount === null) totalWeight += sample.value;
    }
    const resolved: { coordinates: Coordinates[]; count: number }[] = [];
    for (const sample of samples) {
      const count =
        sample.aircraftCount ??
        (totalWeight > 0 && sample.value > 0
          ? Math.max(
              1,
              Math.round(resolvedAircraftCount * (sample.value / totalWeight)),
            )
          : 0);
      if (count > 0) resolved.push({ coordinates: sample.coordinates, count });
    }
    return resolved;
  }, [resolvedAircraftCount, samples]);
  const makeAircraftData = useCallback(
    (elapsed: number, moving: boolean): GeoJsonCollection => {
      const features: GeoJsonFeature[] = [];
      for (
        let routeIndex = 0;
        routeIndex < trafficSamples.length;
        routeIndex += 1
      ) {
        const sample = trafficSamples[routeIndex];
        const routeDuration =
          Math.max(1000, duration) * (0.92 + (routeIndex % 4) * 0.06);
        for (
          let aircraftIndex = 0;
          aircraftIndex < sample.count;
          aircraftIndex += 1
        ) {
          const initialProgress =
            (aircraftIndex + 0.5) / sample.count + routeIndex * 0.071;
          const progress =
            (initialProgress + (moving ? elapsed / routeDuration : 0)) % 1;
          const position = positionAlong(sample.coordinates, progress);
          features.push({
            type: "Feature",
            properties: { heading: position.heading },
            geometry: { type: "Point", coordinates: position.coordinate },
          });
        }
      }
      return { type: "FeatureCollection", features };
    },
    [duration, trafficSamples],
  );
  const initialAircraftData = useMemo(
    () => makeAircraftData(0, false),
    [makeAircraftData],
  );
  const aircraftImage = useMemo<OverlayImageResource>(
    () => ({
      id: aircraftImageId,
      signature: color,
      create: () => makeFlightFlowAircraftImage(color),
      pixelRatio: FLIGHT_FLOW_AIRCRAFT_IMAGE_PIXEL_RATIO,
    }),
    [aircraftImageId, color],
  );
  const aircraftLayers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: aircraftLayerId,
        source: aircraftSourceId,
        type: "symbol",
        layout: {
          "icon-image": aircraftImageId,
          "icon-size": resolvedAircraftSize / FLIGHT_FLOW_AIRCRAFT_IMAGE_SIZE,
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-rotate": ["get", "heading"],
          "icon-rotation-alignment": "map",
          "icon-pitch-alignment": "map",
        },
        paint: {
          "icon-opacity": 0.96,
        },
      },
    ],
    [aircraftImageId, aircraftLayerId, aircraftSourceId, resolvedAircraftSize],
  );
  useGeoJsonOverlay(
    aircraftSourceId,
    initialAircraftData,
    aircraftLayers,
    undefined,
    aircraftImage,
  );

  const { map, isLoaded } = useMap();
  const frameRef = useRef<number | null>(null);
  const updateAircraft = useCallback(
    (elapsed: number, moving: boolean) => {
      if (!map || trafficSamples.length === 0) return;
      const source = map.getSource(
        aircraftSourceId,
      ) as MapLibreGL.GeoJSONSource;
      source?.setData(
        makeAircraftData(
          elapsed,
          moving,
        ) as MapLibreGL.GeoJSONSourceSpecification["data"],
      );
    },
    [aircraftSourceId, makeAircraftData, map, trafficSamples.length],
  );

  useEffect(() => {
    if (!map || !isLoaded) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!animate || reducedMotion) {
      updateAircraft(0, false);
      return;
    }
    const startedAt = performance.now();
    let lastUpdate = 0;
    const tick = (now: number) => {
      if (now - lastUpdate >= 1000 / 30) {
        updateAircraft(now - startedAt, true);
        lastUpdate = now;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [animate, isLoaded, map, updateAircraft]);

  return null;
}

export type DayNightTerminatorProps = {
  /**
   * Moment to draw: a Date, ISO string, or Unix milliseconds. When omitted,
   * the layer follows the current time and refreshes every `refreshInterval`.
   */
  time?: SunTime;
  /** Optional unique identifier for this layer */
  id?: string;
  /** Night shade color (default: "#0b1533") */
  color?: string;
  /** Opacity of the darkest part of the night, from 0 to 1 (default: 0.32) */
  opacity?: number;
  /**
   * Shade civil, nautical and astronomical twilight as progressively darker
   * bands instead of one flat night polygon (default: true).
   */
  twilight?: boolean;
  /** Draw the day/night line itself (default: true) */
  showLine?: boolean;
  /** Mark the point where the sun is directly overhead (default: true) */
  showSun?: boolean;
  /** Refresh interval in ms when `time` is omitted (default: 60000) */
  refreshInterval?: number;
};

/** Twilight steps: sun elevation thresholds in degrees below the horizon. */
const TWILIGHT_DEPTHS = [0, 6, 12, 18] as const;
const DEGREE_KM = (Math.PI * EARTH_RADIUS_KM) / 180;

function useCurrentTime(enabled: boolean, interval: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    // Catch up at once when live mode starts after a controlled `time`.
    const catchUp = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(
      () => setNow(Date.now()),
      Math.max(1000, interval),
    );
    return () => {
      clearTimeout(catchUp);
      clearInterval(timer);
    };
  }, [enabled, interval]);
  return now;
}

function SunGlyph() {
  return (
    <svg aria-hidden="true" width={22} height={22} viewBox="0 0 24 24">
      <circle
        cx="12"
        cy="12"
        r="5"
        fill="#f59e0b"
        stroke="#fff"
        strokeWidth="1.5"
      />
      {Array.from({ length: 8 }, (_, index) => {
        const angle = (index * Math.PI) / 4;
        return (
          <line
            key={index}
            x1={12 + Math.cos(angle) * 7.6}
            y1={12 + Math.sin(angle) * 7.6}
            x2={12 + Math.cos(angle) * 10.4}
            y2={12 + Math.sin(angle) * 10.4}
            stroke="#f59e0b"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

/**
 * Shades the night side of the Earth for a given moment. Render it before
 * routes so it sits underneath them.
 */
function DayNightTerminator({
  time,
  id: propId,
  color = "#0b1533",
  opacity = 0.32,
  twilight = true,
  showLine = true,
  showSun = true,
  refreshInterval = 60_000,
}: DayNightTerminatorProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `day-night-source-${id}`;
  const fillLayerId = `day-night-fill-${id}`;
  const lineLayerId = `day-night-line-${id}`;
  const now = useCurrentTime(time === undefined, refreshInterval);

  let timestamp = now;
  if (time !== undefined) {
    timestamp =
      time instanceof Date ? time.getTime() : new Date(time).getTime();
  }
  const validTime = !Number.isNaN(timestamp);
  if (!validTime) console.warn(`DayNightTerminator: invalid time "${time}"`);

  const subsolar = useMemo(
    () => (validTime ? getSubsolarPoint(timestamp) : null),
    [timestamp, validTime],
  );

  const data = useMemo<GeoJsonCollection>(() => {
    if (!subsolar) return EMPTY_COLLECTION;
    const terminator = getTerminatorLine(timestamp);
    const nightRing = closeRing([
      ...terminator.coordinates,
      [180, terminator.nightPole],
      [-180, terminator.nightPole],
    ]);
    const depths = twilight ? TWILIGHT_DEPTHS : ([0] as const);
    // Stacked bands compound, so each one takes a share that adds up to
    // `opacity` where all of them overlap.
    const bandOpacity = 1 - Math.pow(1 - clamp(opacity), 1 / depths.length);
    const antisolar: Coordinates = [
      normalizeLongitude(subsolar.longitude + 180),
      -subsolar.latitude,
    ];

    const features: GeoJsonFeature[] = depths.map((depth) => ({
      type: "Feature",
      properties: { kind: "night", depth, opacity: bandOpacity },
      geometry:
        depth === 0
          ? { type: "Polygon", coordinates: [nightRing] }
          : {
              type: "MultiPolygon",
              coordinates: geodesicCircleGeometry(
                antisolar,
                (90 - depth) * DEGREE_KM,
                180,
              ).polygons,
            },
    }));
    features.push({
      type: "Feature",
      properties: { kind: "line" },
      geometry: { type: "LineString", coordinates: terminator.coordinates },
    });
    return { type: "FeatureCollection", features };
  }, [opacity, subsolar, timestamp, twilight]);

  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: fillLayerId,
        source: sourceId,
        type: "fill",
        filter: ["==", ["get", "kind"], "night"],
        paint: {
          "fill-color": color,
          "fill-opacity": ["get", "opacity"],
          "fill-antialias": false,
        },
      },
      {
        id: lineLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "line"],
        layout: { visibility: showLine ? "visible" : "none" },
        paint: {
          "line-color": colorWithAlpha(color, 0.45),
          "line-width": 1,
          "line-dasharray": [3, 2],
        },
      },
    ],
    [color, fillLayerId, lineLayerId, showLine, sourceId],
  );
  useGeoJsonOverlay(sourceId, data, layers);

  if (!showSun || !subsolar) return null;
  return (
    <MapMarker longitude={subsolar.longitude} latitude={subsolar.latitude}>
      <MarkerContent className="cursor-default">
        <SunGlyph />
      </MarkerContent>
    </MapMarker>
  );
}

export type JetStreamColorStop = {
  /** Wind speed, in knots */
  speed: number;
  color: string;
  /** Opacity at this speed, from 0 to 1 */
  opacity: number;
};

export type JetStreamLayerProps = {
  /**
   * Area to fetch, as [west, south, east, north] in degrees. `east` may pass
   * 180 to cross the antimeridian, e.g. [100, 10, 250, 65] for the North
   * Pacific. Default: the whole world, on a coarse grid.
   */
  bounds?: WindFieldBounds;
  /** Forecast moment: a Date, ISO string, or Unix milliseconds (default: now) */
  time?: SunTime;
  /** Pressure level in hPa: 250 is the core of the jet stream (default: 250) */
  pressureLevel?: WindPressureLevel;
  /** Grid spacing in degrees (default: about 600 points over `bounds`) */
  step?: number;
  /** A wind field you already have; skips the Open-Meteo request */
  field?: WindField;
  /** Optional unique identifier for this layer */
  id?: string;
  /** Shade the map by wind speed (default: true) */
  showSpeed?: boolean;
  /** Opacity of the wind-speed shading, from 0 to 1 (default: 0.55) */
  speedOpacity?: number;
  /** Speed-to-color ramp for the shading (default: clear below 50 kt, to rose at 200 kt) */
  colorStops?: readonly JetStreamColorStop[];
  /** Draw moving streamlines that follow the wind (default: true) */
  showStreamlines?: boolean;
  /** Streamline color (default: "#0f172a") */
  streamlineColor?: string;
  /** Streamline opacity, from 0 to 1 (default: 0.5) */
  streamlineOpacity?: number;
  /** Number of streamline particles (default: 900) */
  particleCount?: number;
  /** Multiplier for how fast the streamlines move (default: 1) */
  speedFactor?: number;
  /**
   * Animate the streamlines (default: true). When false, or when the user
   * prefers reduced motion, they are drawn once as still traces.
   */
  animate?: boolean;
  /** Called with the wind field once it is loaded */
  onLoad?: (field: WindField) => void;
  /** Called when the wind field cannot be fetched */
  onError?: (error: Error) => void;
};

const JET_STREAM_COLOR_STOPS: readonly JetStreamColorStop[] = [
  { speed: 50, color: "#7dd3fc", opacity: 0 },
  { speed: 80, color: "#38bdf8", opacity: 0.35 },
  { speed: 110, color: "#3b82f6", opacity: 0.55 },
  { speed: 140, color: "#8b5cf6", opacity: 0.7 },
  { speed: 170, color: "#d946ef", opacity: 0.8 },
  { speed: 200, color: "#f43f5e", opacity: 0.9 },
];

const WORLD_WIND_BOUNDS: WindFieldBounds = [-180, -75, 180, 80];
const TRANSPARENT_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function parseHexColor(color: string): [number, number, number] {
  const hex = color.trim().replace("#", "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((channel) => channel + channel)
          .join("")
      : hex.slice(0, 6);
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value)) return [0, 0, 0];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** RGBA for a wind speed, interpolated along the color stops. */
function jetStreamColor(
  speed: number,
  stops: readonly JetStreamColorStop[],
): [number, number, number, number] {
  if (stops.length === 0) return [0, 0, 0, 0];
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (speed <= first.speed)
    return [...parseHexColor(first.color), first.opacity];
  if (speed >= last.speed) return [...parseHexColor(last.color), last.opacity];
  const upper = stops.findIndex((stop) => stop.speed >= speed);
  const a = stops[upper - 1];
  const b = stops[upper];
  const t = (speed - a.speed) / Math.max(1e-6, b.speed - a.speed);
  const ca = parseHexColor(a.color);
  const cb = parseHexColor(b.color);
  return [
    ca[0] + (cb[0] - ca[0]) * t,
    ca[1] + (cb[1] - ca[1]) * t,
    ca[2] + (cb[2] - ca[2]) * t,
    a.opacity + (b.opacity - a.opacity) * t,
  ];
}

function mercatorY(latitude: number) {
  return Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360));
}

function inverseMercatorY(y: number) {
  return ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI;
}

/**
 * Paint the wind speed into an image laid out in Mercator rows, so the image
 * source can stretch it linearly between its corners.
 */
function renderWindSpeedImage(
  field: WindField,
  stops: readonly JetStreamColorStop[],
) {
  const [west, south, east, north] = field.bounds;
  const width = Math.min(1024, Math.max(64, field.columns * 8));
  const top = mercatorY(north);
  const bottom = mercatorY(south);
  const height = Math.min(
    1024,
    Math.max(
      64,
      Math.round((width * (top - bottom)) / (((east - west) * Math.PI) / 180)),
    ),
  );
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    const latitude = inverseMercatorY(
      top - ((y + 0.5) / height) * (top - bottom),
    );
    for (let x = 0; x < width; x += 1) {
      const longitude = west + ((x + 0.5) / width) * (east - west);
      const wind = sampleWindField(field, longitude, latitude);
      if (!wind) continue;
      const [r, g, b, a] = jetStreamColor(wind.speed, stops);
      const offset = (y * width + x) * 4;
      image.data[offset] = r;
      image.data[offset + 1] = g;
      image.data[offset + 2] = b;
      image.data[offset + 3] = a * 255;
    }
  }
  context.putImageData(image, 0, 0);
  return {
    url: canvas.toDataURL("image/png"),
    coordinates: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ] as [Coordinates, Coordinates, Coordinates, Coordinates],
  };
}

function useWindField(
  enabled: boolean,
  bounds: WindFieldBounds,
  timestamp: number,
  pressureLevel: WindPressureLevel,
  step: number | undefined,
  onError: ((error: Error) => void) | undefined,
) {
  const [field, setField] = useState<WindField | null>(null);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  const boundsKey = bounds.join(",");
  // Forecasts are hourly, so a new hour is the only time change worth a fetch.
  const hour = Math.round(timestamp / 3_600_000);

  useEffect(() => {
    if (!enabled || Number.isNaN(hour)) return;
    const controller = new AbortController();
    fetchWindField(boundsKey.split(",").map(Number) as WindFieldBounds, {
      time: new Date(hour * 3_600_000),
      pressureLevel,
      step,
      signal: controller.signal,
    })
      .then(setField)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const resolved =
          error instanceof Error ? error : new Error(String(error));
        if (onErrorRef.current) onErrorRef.current(resolved);
        else console.warn("JetStreamLayer:", resolved);
      });
    return () => controller.abort();
  }, [enabled, boundsKey, hour, pressureLevel, step]);

  return field;
}

type Particle = {
  longitude: number;
  latitude: number;
  age: number;
  life: number;
};

/**
 * Wind particles drawn on a canvas laid over the map. They move in longitude
 * and latitude, so they stay put on the ground as the map pans and zooms.
 */
function useWindStreamlines(
  map: MapLibreGL.Map | null,
  isLoaded: boolean,
  field: WindField | null,
  {
    enabled,
    color,
    opacity,
    particleCount,
    speedFactor,
    animate,
  }: {
    enabled: boolean;
    color: string;
    opacity: number;
    particleCount: number;
    speedFactor: number;
    animate: boolean;
  },
) {
  useEffect(() => {
    if (!map || !isLoaded || !field || !enabled) return;
    const glCanvas = map.getCanvas();
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
    glCanvas.after(canvas);
    const context = canvas.getContext("2d");
    if (!context) {
      canvas.remove();
      return;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const moving = animate && !reducedMotion;
    const [red, green, blue] = parseHexColor(color);
    const [west, south, east, north] = field.bounds;
    const count = Math.max(0, Math.round(particleCount));
    let width = 0;
    let height = 0;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      width = glCanvas.clientWidth;
      height = glCanvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.lineCap = "butt";
    };

    /** Screen position of a point, on the world copy nearest the map center. */
    const project = (longitude: number, latitude: number) => {
      const centerLongitude = map.getCenter().lng;
      const shifted =
        longitude + 360 * Math.round((centerLongitude - longitude) / 360);
      return map.project([shifted, latitude]);
    };

    const onScreen = (point: { x: number; y: number }) =>
      point.x >= -20 &&
      point.y >= -20 &&
      point.x <= width + 20 &&
      point.y <= height + 20;

    const spawn = (particle: Particle) => {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        particle.longitude = west + Math.random() * (east - west);
        particle.latitude = south + Math.random() * (north - south);
        if (onScreen(project(particle.longitude, particle.latitude))) break;
      }
      particle.age = 0;
      particle.life = 40 + Math.random() * 80;
    };

    const particles: Particle[] = Array.from({ length: count }, () => {
      const particle = { longitude: 0, latitude: 0, age: 0, life: 0 };
      return particle;
    });

    /** Advance one particle; returns its speed or null if it left the field. */
    const advance = (particle: Particle) => {
      const wind = sampleWindField(
        field,
        particle.longitude,
        particle.latitude,
      );
      if (!wind) return null;
      // About 1.8 px per frame at 150 kt, whatever the zoom.
      const degreesPerPixel = 360 / (512 * Math.pow(2, map.getZoom()));
      const scale = 0.012 * speedFactor * degreesPerPixel;
      const cosLatitude = Math.max(
        0.2,
        Math.cos((particle.latitude * Math.PI) / 180),
      );
      particle.longitude += (wind.u * scale) / cosLatitude;
      particle.latitude += wind.v * scale;
      particle.age += 1;
      return wind.speed;
    };

    const alphaFor = (speed: number) =>
      opacity * clamp(0.25 + (speed - 30) / 150, 0.25, 1);

    // Group segments into a few alpha buckets to keep draw calls low.
    const BUCKETS = 4;
    const drawSegments = (segments: number[][]) => {
      segments.forEach((bucket, index) => {
        if (bucket.length === 0) return;
        context.strokeStyle = `rgba(${red},${green},${blue},${opacity * ((index + 1) / BUCKETS)})`;
        context.beginPath();
        for (let i = 0; i < bucket.length; i += 4) {
          context.moveTo(bucket[i], bucket[i + 1]);
          context.lineTo(bucket[i + 2], bucket[i + 3]);
        }
        context.stroke();
      });
    };
    const bucketOf = (speed: number) =>
      Math.min(
        BUCKETS - 1,
        Math.floor((alphaFor(speed) / Math.max(1e-6, opacity)) * BUCKETS),
      );

    const drawStill = () => {
      context.clearRect(0, 0, width, height);
      context.lineWidth = 1.1;
      const segments: number[][] = Array.from({ length: BUCKETS }, () => []);
      for (const particle of particles) {
        spawn(particle);
        let previous = project(particle.longitude, particle.latitude);
        for (let stepIndex = 0; stepIndex < 24; stepIndex += 1) {
          const speed = advance(particle);
          if (speed === null) break;
          const next = project(particle.longitude, particle.latitude);
          if (Math.abs(next.x - previous.x) < 50)
            segments[bucketOf(speed)].push(
              previous.x,
              previous.y,
              next.x,
              next.y,
            );
          previous = next;
        }
      }
      drawSegments(segments);
    };

    let frame = 0;
    let interacting = false;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (interacting) {
        context.clearRect(0, 0, width, height);
        return;
      }
      // Fade the previous frame to leave short trails.
      context.globalCompositeOperation = "destination-in";
      context.fillStyle = "rgba(0,0,0,0.94)";
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = "source-over";
      context.lineWidth = 1;
      const segments: number[][] = Array.from({ length: BUCKETS }, () => []);
      for (const particle of particles) {
        if (particle.age > particle.life) {
          spawn(particle);
          continue;
        }
        const before = project(particle.longitude, particle.latitude);
        const speed = advance(particle);
        if (speed === null) {
          spawn(particle);
          continue;
        }
        const after = project(particle.longitude, particle.latitude);
        if (Math.abs(after.x - before.x) < 50)
          segments[bucketOf(speed)].push(before.x, before.y, after.x, after.y);
      }
      drawSegments(segments);
    };

    const handleMoveStart = () => {
      interacting = true;
      context.clearRect(0, 0, width, height);
    };
    const handleMoveEnd = () => {
      interacting = false;
      if (moving) {
        for (const particle of particles) spawn(particle);
        particles.forEach((particle) => {
          particle.age = Math.random() * particle.life;
        });
      } else {
        drawStill();
      }
    };
    const handleResize = () => {
      resize();
      if (!moving) drawStill();
    };

    resize();
    if (moving) {
      for (const particle of particles) {
        spawn(particle);
        particle.age = Math.random() * particle.life;
      }
      frame = requestAnimationFrame(tick);
    } else {
      drawStill();
    }
    map.on("movestart", handleMoveStart);
    map.on("moveend", handleMoveEnd);
    map.on("resize", handleResize);

    return () => {
      cancelAnimationFrame(frame);
      map.off("movestart", handleMoveStart);
      map.off("moveend", handleMoveEnd);
      map.off("resize", handleResize);
      canvas.remove();
    };
  }, [
    map,
    isLoaded,
    field,
    enabled,
    color,
    opacity,
    particleCount,
    speedFactor,
    animate,
  ]);
}

/**
 * Draws the jet-stream-level wind from Open-Meteo's public GFS forecast:
 * a wind-speed shading under your routes and streamlines that follow the
 * wind. Render it before routes so the shading sits underneath them.
 */
function JetStreamLayer({
  bounds = WORLD_WIND_BOUNDS,
  time,
  pressureLevel = 250,
  step,
  field: fieldProp,
  id: propId,
  showSpeed = true,
  speedOpacity = 0.55,
  colorStops = JET_STREAM_COLOR_STOPS,
  showStreamlines = true,
  streamlineColor = "#0f172a",
  streamlineOpacity = 0.5,
  particleCount = 900,
  speedFactor = 1,
  animate = true,
  onLoad,
  onError,
}: JetStreamLayerProps) {
  const { map, isLoaded } = useMap();
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `jet-stream-source-${id}`;
  const layerId = `jet-stream-speed-${id}`;
  const [startTime] = useState(() => Date.now());

  let timestamp = startTime;
  if (time !== undefined) {
    timestamp =
      time instanceof Date ? time.getTime() : new Date(time).getTime();
  }

  const fetched = useWindField(
    !fieldProp,
    bounds,
    timestamp,
    pressureLevel,
    step,
    onError,
  );
  const field = fieldProp ?? fetched;

  const onLoadRef = useRef(onLoad);
  useEffect(() => {
    onLoadRef.current = onLoad;
  });
  useEffect(() => {
    if (field) onLoadRef.current?.(field);
  }, [field]);

  // Add the raster layer at mount, before the wind arrives, so that it sits
  // under any route added after this component.
  useEffect(() => {
    if (!map || !isLoaded || map.getSource(sourceId)) return;
    map.addSource(sourceId, {
      type: "image",
      url: TRANSPARENT_PIXEL,
      coordinates: [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
    });
    map.addLayer({
      id: layerId,
      type: "raster",
      source: sourceId,
      paint: {
        "raster-opacity": speedOpacity,
        "raster-fade-duration": 0,
        "raster-resampling": "linear",
      },
    });
    return () => {
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        // The map or its style may already be disposed.
      }
    };
    // Opacity is updated below without remounting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, isLoaded, sourceId, layerId]);

  const stopsKey = JSON.stringify(colorStops);
  const image = useMemo(() => {
    if (!field || typeof document === "undefined") return null;
    return renderWindSpeedImage(field, JSON.parse(stopsKey));
  }, [field, stopsKey]);

  useEffect(() => {
    if (!map || !isLoaded) return;
    const source = map.getSource(sourceId) as
      | MapLibreGL.ImageSource
      | undefined;
    if (!source || !image) return;
    source.updateImage({ url: image.url, coordinates: image.coordinates });
  }, [map, isLoaded, sourceId, image]);

  useEffect(() => {
    if (!map || !isLoaded || !map.getLayer(layerId)) return;
    map.setPaintProperty(layerId, "raster-opacity", clamp(speedOpacity));
    map.setLayoutProperty(
      layerId,
      "visibility",
      showSpeed ? "visible" : "none",
    );
  }, [map, isLoaded, layerId, speedOpacity, showSpeed]);

  useWindStreamlines(map, isLoaded, field, {
    enabled: showStreamlines,
    color: streamlineColor,
    opacity: clamp(streamlineOpacity),
    particleCount,
    speedFactor,
    animate,
  });

  return null;
}

/**
 * NASA's VIIRS Black Marble city lights from the GIBS tile service: public,
 * keyless, CORS-enabled Web Mercator tiles. Please credit NASA Earth
 * Observatory / GIBS when you use them.
 */
export const NIGHT_LIGHTS_TILES =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png";

export type NightLightsLayerProps = {
  /**
   * Moment to draw: a Date, ISO string, or Unix milliseconds. When omitted,
   * the layer follows the current time and refreshes every `refreshInterval`.
   */
  time?: SunTime;
  /** Optional unique identifier for this layer */
  id?: string;
  /**
   * Night-lights tile URL template with {z}, {x} and {y}, in Web Mercator.
   * The server must send CORS headers so the tiles can be read.
   * Default: NASA's VIIRS Black Marble on GIBS.
   */
  tiles?: string;
  /**
   * Tile zoom the lights are read at: 1 to 4. Each step doubles the
   * sharpness and quadruples the tiles fetched (default: 3, 64 tiles).
   */
  detail?: number;
  /** Color of the lights (default: "#ffd27a", a sodium-lamp amber) */
  color?: string;
  /** Opacity of the brightest lights, from 0 to 1 (default: 0.95) */
  opacity?: number;
  /**
   * Brightness, from 0 to 1, below which a pixel of the imagery counts as
   * dark ground rather than light (default: 0.18).
   */
  threshold?: number;
  /**
   * Fade the lights in through civil and nautical twilight (default: true).
   * When false, they switch on at sunset.
   */
  twilight?: boolean;
  /** Refresh interval in ms when `time` is omitted (default: 60000) */
  refreshInterval?: number;
  /** Called once the imagery is loaded and the first frame is drawn */
  onLoad?: () => void;
  /** Called when none of the tiles can be loaded */
  onError?: (error: Error) => void;
};

const DEG_TO_RAD = Math.PI / 180;
/** Web Mercator's latitude limit, where the tile pyramid ends. */
const MERCATOR_LIMIT = 85.05112878;
/** Sine of the sun elevation (-9°) at which the lights are fully on. */
const LIGHTS_FULL_SINE = Math.sin(-9 * DEG_TO_RAD);
/** Sine of the standard sunset elevation (-0.833°). */
const SUNSET_SINE = Math.sin(-0.833 * DEG_TO_RAD);

type NightLightsImagery = {
  size: number;
  /** Pixel index of each lit pixel */
  index: Uint32Array;
  /** Row and column of each lit pixel */
  row: Uint16Array;
  column: Uint16Array;
  /** Brightness of each lit pixel, from 0 to 1 */
  strength: Float32Array;
  /** Per row: sine and cosine of the latitude */
  sinLatitude: Float64Array;
  cosLatitude: Float64Array;
  /** Per column: longitude in degrees */
  longitude: Float64Array;
};

function loadTileImage(url: string, signal: AbortSignal) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    const abort = () => {
      image.src = "";
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", abort, { once: true });
    image.onload = () => {
      signal.removeEventListener("abort", abort);
      resolve(image);
    };
    image.onerror = () => {
      signal.removeEventListener("abort", abort);
      reject(new Error(`Could not load night-lights tile ${url}`));
    };
    image.src = url;
  });
}

/**
 * Fetch the world at one tile zoom, stitch it into a Mercator image and keep
 * only the pixels bright enough to be lights. Night-lights imagery is mostly
 * dark, so later frames only touch a few percent of the pixels.
 */
async function loadNightLightsImagery(
  template: string,
  zoom: number,
  threshold: number,
  signal: AbortSignal,
): Promise<NightLightsImagery> {
  const count = 2 ** zoom;
  const size = count * 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D is not available");

  const jobs: Promise<boolean>[] = [];
  for (let y = 0; y < count; y += 1) {
    for (let x = 0; x < count; x += 1) {
      const url = template
        .replace("{z}", String(zoom))
        .replace("{x}", String(x))
        .replace("{y}", String(y));
      jobs.push(
        loadTileImage(url, signal).then(
          (image) => {
            context.drawImage(image, x * 256, y * 256, 256, 256);
            return true;
          },
          (error: unknown) => {
            if (signal.aborted) throw error;
            return false;
          },
        ),
      );
    }
  }
  const loaded = await Promise.all(jobs);
  if (!loaded.some(Boolean)) {
    throw new Error(`Could not load any night-lights tiles from ${template}`);
  }

  const pixels = context.getImageData(0, 0, size, size).data;
  const floor = clamp(threshold, 0, 1);
  const index: number[] = [];
  const strength: number[] = [];
  for (let offset = 0, pixel = 0; offset < pixels.length; offset += 4) {
    const luminance =
      (0.2126 * pixels[offset] +
        0.7152 * pixels[offset + 1] +
        0.0722 * pixels[offset + 2]) /
      255;
    if (luminance > floor && pixels[offset + 3] > 0) {
      index.push(pixel);
      // A gentle curve keeps suburbs visible next to bright city centers.
      strength.push(Math.pow((luminance - floor) / (1 - floor), 0.75));
    }
    pixel += 1;
  }

  const row = new Uint16Array(index.length);
  const column = new Uint16Array(index.length);
  for (let i = 0; i < index.length; i += 1) {
    row[i] = Math.floor(index[i] / size);
    column[i] = index[i] - row[i] * size;
  }
  const sinLatitude = new Float64Array(size);
  const cosLatitude = new Float64Array(size);
  const longitude = new Float64Array(size);
  for (let i = 0; i < size; i += 1) {
    const latitude = inverseMercatorY(Math.PI * (1 - (2 * (i + 0.5)) / size));
    sinLatitude[i] = Math.sin(latitude * DEG_TO_RAD);
    cosLatitude[i] = Math.cos(latitude * DEG_TO_RAD);
    longitude[i] = -180 + ((i + 0.5) / size) * 360;
  }
  return {
    size,
    index: Uint32Array.from(index),
    row,
    column,
    strength: Float32Array.from(strength),
    sinLatitude,
    cosLatitude,
    longitude,
  };
}

/** Paint the lights that are in the dark at `timestamp` into `image`. */
function paintNightLights(
  image: ImageData,
  imagery: NightLightsImagery,
  timestamp: number,
  { rgb, twilight }: { rgb: [number, number, number]; twilight: boolean },
) {
  const data = image.data;
  data.fill(0);
  const subsolar = getSubsolarPoint(timestamp);
  const sinDeclination = Math.sin(subsolar.latitude * DEG_TO_RAD);
  const cosDeclination = Math.cos(subsolar.latitude * DEG_TO_RAD);
  const cosHourAngle = new Float64Array(imagery.size);
  for (let i = 0; i < imagery.size; i += 1) {
    cosHourAngle[i] = Math.cos(
      (imagery.longitude[i] - subsolar.longitude) * DEG_TO_RAD,
    );
  }
  const [red, green, blue] = rgb;
  for (let i = 0; i < imagery.index.length; i += 1) {
    const row = imagery.row[i];
    const sunSine =
      imagery.sinLatitude[row] * sinDeclination +
      imagery.cosLatitude[row] *
        cosDeclination *
        cosHourAngle[imagery.column[i]];
    let night: number;
    if (twilight) {
      const t = clamp(
        (sunSine - SUNSET_SINE) / (LIGHTS_FULL_SINE - SUNSET_SINE),
      );
      night = t * t * (3 - 2 * t);
    } else {
      night = sunSine < SUNSET_SINE ? 1 : 0;
    }
    if (night <= 0) continue;
    const offset = imagery.index[i] * 4;
    data[offset] = red;
    data[offset + 1] = green;
    data[offset + 2] = blue;
    data[offset + 3] = Math.round(255 * imagery.strength[i] * night);
  }
}

/**
 * City lights on the night side of the Earth: NASA's Black Marble imagery,
 * lit wherever the sun is down at `time` and faded through twilight. Pair it
 * with DayNightTerminator, rendered first, so the lights glow on the shade.
 */
function NightLightsLayer({
  time,
  id: propId,
  tiles = NIGHT_LIGHTS_TILES,
  detail = 3,
  color = "#ffd27a",
  opacity = 0.95,
  threshold = 0.18,
  twilight = true,
  refreshInterval = 60_000,
  onLoad,
  onError,
}: NightLightsLayerProps) {
  const { map, isLoaded } = useMap();
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `night-lights-source-${id}`;
  const layerId = `night-lights-${id}`;
  const now = useCurrentTime(time === undefined, refreshInterval);
  const zoom = Math.round(clamp(detail, 1, 4));

  let timestamp = now;
  if (time !== undefined) {
    timestamp =
      time instanceof Date ? time.getTime() : new Date(time).getTime();
  }
  const validTime = !Number.isNaN(timestamp);
  if (!validTime) console.warn(`NightLightsLayer: invalid time "${time}"`);

  const [imagery, setImagery] = useState<NightLightsImagery | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<ImageData | null>(null);
  const onLoadRef = useRef(onLoad);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onLoadRef.current = onLoad;
    onErrorRef.current = onError;
  });

  useEffect(() => {
    const controller = new AbortController();
    loadNightLightsImagery(tiles, zoom, threshold, controller.signal)
      .then(setImagery)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const resolved =
          error instanceof Error ? error : new Error(String(error));
        if (onErrorRef.current) onErrorRef.current(resolved);
        else console.warn("NightLightsLayer:", resolved);
      });
    return () => controller.abort();
  }, [tiles, zoom, threshold]);

  // Add the layer at mount, before the imagery arrives, so that it sits
  // under any route added after this component.
  useEffect(() => {
    if (!map || !isLoaded || map.getSource(sourceId)) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    canvasRef.current = canvas;
    map.addSource(sourceId, {
      type: "canvas",
      canvas,
      animate: false,
      coordinates: [
        [-180, MERCATOR_LIMIT],
        [180, MERCATOR_LIMIT],
        [180, -MERCATOR_LIMIT],
        [-180, -MERCATOR_LIMIT],
      ],
    });
    map.addLayer({
      id: layerId,
      type: "raster",
      source: sourceId,
      paint: {
        // Starts hidden and fades in once the first imagery frame paints.
        "raster-opacity": 0,
        "raster-opacity-transition": { duration: 900, delay: 0 },
        "raster-fade-duration": 0,
        "raster-resampling": "linear",
      },
    });
    return () => {
      canvasRef.current = null;
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        // The map or its style may already be disposed.
      }
    };
  }, [map, isLoaded, sourceId, layerId]);

  // Opacity is applied here, without remounting the layer.
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    if (!map || !isLoaded || !map.getLayer(layerId)) return;
    map.setPaintProperty(
      layerId,
      "raster-opacity",
      painted ? clamp(opacity) : 0,
    );
  }, [map, isLoaded, layerId, opacity, painted]);

  const loadedRef = useRef(false);
  const colorKey = color;
  useEffect(() => {
    if (!map || !isLoaded || !imagery) return;
    const canvas = canvasRef.current;
    const source = map.getSource(sourceId) as
      | MapLibreGL.CanvasSource
      | undefined;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !source) return;
    // Paint on the next frame, so a fast-moving clock costs one paint per
    // frame at most.
    const frame = requestAnimationFrame(() => {
      if (canvas.width !== imagery.size) {
        canvas.width = imagery.size;
        canvas.height = imagery.size;
      }
      if (imageRef.current?.width !== imagery.size) {
        imageRef.current = context.createImageData(imagery.size, imagery.size);
      }
      const image = imageRef.current;
      // An invalid time clears the lights, as the terminator clears its shade.
      if (validTime) {
        paintNightLights(image, imagery, timestamp, {
          rgb: parseHexColor(colorKey),
          twilight,
        });
      } else {
        image.data.fill(0);
      }
      context.putImageData(image, 0, 0);
      // A paused canvas source only re-uploads while playing: play for the
      // next render, then pause again.
      source.play();
      map.once("render", () => {
        if (map.getSource(sourceId) === source) source.pause();
      });
      map.triggerRepaint();
      setPainted(true);
      if (validTime && !loadedRef.current) {
        loadedRef.current = true;
        onLoadRef.current?.();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    map,
    isLoaded,
    imagery,
    sourceId,
    timestamp,
    validTime,
    colorKey,
    twilight,
  ]);

  return null;
}

export {
  FlightTracker,
  FlightRouteLabel,
  // Shared with flight-window-view-guide.tsx
  useGeoJsonOverlay,
  coordinatesToGeometry,
  makeArcCoordinates,
  resolveRef,
  colorWithAlpha,
  FlightNetwork,
  FlightRange,
  EtopsLayer,
  analyzeEtopsRoute,
  AirspaceAvoidanceLayer,
  analyzeAirspaceAvoidance,
  AircraftTrail,
  FlightFlow,
  DayNightTerminator,
  JetStreamLayer,
  NightLightsLayer,
};
