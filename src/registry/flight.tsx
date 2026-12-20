"use client";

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
import greatCircle from "@turf/great-circle";
import bearing from "@turf/bearing";

import {
  useMap,
  MapMarker,
  MarkerContent,
  MapPopup,
  MarkerLabel,
} from "@/components/ui/map";
import { cn } from "@/lib/utils";

import { airports, type AirportInfo, type AirportRef } from "./flight-airports";
import { getAirportInfo, resolveAirport } from "./flight-airports-utils";
import {
  getFlightSunEvents,
  type FlightSunEventsOptions,
  type SunEvent,
  type SunTime,
} from "./flight-sun";
import {
  compareRouteWinds,
  type RouteWindComparison,
  type WindPressureLevel,
} from "./flight-wind";
export type { AirportInfo, AirportRef } from "./flight-airports";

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
function useFlightMapTheme(): FlightMapTheme {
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

/** Default arc stroke on light basemap when `color` is omitted */
const FLIGHT_ROUTE_COLOR_LIGHT = "#0a0a0a";
/** Default arc stroke on dark basemap when `color` is omitted */
const FLIGHT_ROUTE_COLOR_DARK = "#e8e8e8";

function normalizeAirportRefKey(ref: AirportRef): string {
  if (typeof ref === "string") {
    return `code:${ref.toUpperCase()}`;
  }
  return `coord:${ref[0].toFixed(6)},${ref[1].toFixed(6)}`;
}

function safeResolveAirport(refKey: string): [number, number] | null {
  try {
    if (refKey.startsWith("code:")) {
      return resolveAirport(refKey.slice(5));
    }

    const coordinates = refKey.slice(6).split(",");
    if (coordinates.length !== 2) {
      throw new Error(`Invalid airport coordinate key: "${refKey}"`);
    }

    const longitude = Number(coordinates[0]);
    const latitude = Number(coordinates[1]);
    if (Number.isNaN(longitude) || Number.isNaN(latitude)) {
      throw new Error(`Invalid airport coordinate key: "${refKey}"`);
    }

    return [longitude, latitude];
  } catch (error) {
    console.warn(error);
    return null;
  }
}

type AirportMarkerDedupEntry = {
  ownerId: string;
  markerIds: Set<string>;
};

const airportMarkerDedupStores = new WeakMap<
  MapLibreGL.Map,
  Map<string, AirportMarkerDedupEntry>
>();
const airportMarkerDedupListeners = new WeakMap<
  MapLibreGL.Map,
  Set<() => void>
>();

function getAirportMarkerDedupStore(map: MapLibreGL.Map) {
  let store = airportMarkerDedupStores.get(map);
  if (!store) {
    store = new Map<string, AirportMarkerDedupEntry>();
    airportMarkerDedupStores.set(map, store);
  }
  return store;
}

function getAirportMarkerDedupListeners(map: MapLibreGL.Map) {
  let listeners = airportMarkerDedupListeners.get(map);
  if (!listeners) {
    listeners = new Set<() => void>();
    airportMarkerDedupListeners.set(map, listeners);
  }
  return listeners;
}

function notifyAirportMarkerDedupListeners(map: MapLibreGL.Map) {
  getAirportMarkerDedupListeners(map).forEach((listener) => listener());
}

function subscribeAirportMarkerDedup(
  map: MapLibreGL.Map | null,
  listener: () => void,
) {
  if (!map) return () => {};

  const listeners = getAirportMarkerDedupListeners(map);
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getAirportMarkerOwnerId(
  map: MapLibreGL.Map | null,
  dedupeKey: string,
) {
  if (!map) return null;
  return getAirportMarkerDedupStore(map).get(dedupeKey)?.ownerId ?? null;
}

function claimAirportMarker(
  map: MapLibreGL.Map | null,
  dedupeKey: string,
  markerId: string,
) {
  if (!map) return () => {};

  const store = getAirportMarkerDedupStore(map);
  const existing = store.get(dedupeKey);

  if (!existing) {
    store.set(dedupeKey, {
      ownerId: markerId,
      markerIds: new Set([markerId]),
    });
  } else {
    existing.markerIds.add(markerId);
  }

  notifyAirportMarkerDedupListeners(map);

  return () => {
    const entry = store.get(dedupeKey);
    if (!entry) return;

    entry.markerIds.delete(markerId);

    if (entry.markerIds.size === 0) {
      store.delete(dedupeKey);
    } else if (entry.ownerId === markerId) {
      entry.ownerId = entry.markerIds.values().next().value as string;
    }

    notifyAirportMarkerDedupListeners(map);
  };
}

function useAirportMarkerVisibility(
  map: MapLibreGL.Map | null,
  dedupeKey?: string,
): boolean {
  const markerId = useId();
  const ownerId = useSyncExternalStore(
    useCallback(
      (onStoreChange) => subscribeAirportMarkerDedup(map, onStoreChange),
      [map],
    ),
    () => (dedupeKey ? getAirportMarkerOwnerId(map, dedupeKey) : null),
    () => null,
  );

  useEffect(() => {
    if (!dedupeKey) return;
    return claimAirportMarker(map, dedupeKey, markerId);
  }, [map, dedupeKey, markerId]);

  if (!dedupeKey) return true;
  return ownerId === markerId;
}

/** GeoJSON geometry for an arc — either a single line or multiple segments (antimeridian crossing) */
type ArcGeometry =
  | { type: "LineString"; coordinates: [number, number][] }
  | { type: "MultiLineString"; coordinates: [number, number][][] };

/**
 * Generate great circle arc geometry between two points.
 * Returns a GeoJSON geometry object (LineString or MultiLineString).
 * MultiLineString is returned when the route crosses the antimeridian (180°).
 */
function generateArcGeometry(
  from: [number, number],
  to: [number, number],
  npoints: number = 100,
): ArcGeometry {
  // Handle identical points or very short distances
  if (
    (from[0] === to[0] && from[1] === to[1]) ||
    (Math.abs(from[0] - to[0]) < 0.01 && Math.abs(from[1] - to[1]) < 0.01)
  ) {
    return { type: "LineString", coordinates: [from, to] };
  }

  try {
    const arc = greatCircle(from, to, { npoints });
    const geometry = arc.geometry;

    // Some arc versions split at sampled points without adding the seam
    // intersection. Extend both segments to the same latitude at ±180°.
    // Keep the split so Mercator never draws a line across the whole world.
    if (geometry.type === "MultiLineString") {
      const segments = geometry.coordinates.map((segment) =>
        segment.map(([lng, lat]) => [lng, lat] as [number, number]),
      );
      for (let i = 1; i < segments.length; i++) {
        const previous = segments[i - 1];
        const next = segments[i];
        const end = previous[previous.length - 1];
        const start = next[0];
        if (!end || !start || Math.abs(end[0] - start[0]) <= 180) continue;
        const seam = end[0] > 0 ? 180 : -180;
        const unwrappedStart = start[0] + (seam > 0 ? 360 : -360);
        const span = unwrappedStart - end[0];
        if (span === 0) continue;
        const fraction = (seam - end[0]) / span;
        const latitude = end[1] + fraction * (start[1] - end[1]);
        if (end[0] !== seam) previous.push([seam, latitude]);
        if (start[0] !== -seam) next.unshift([-seam, latitude]);
      }
      return { type: "MultiLineString", coordinates: segments };
    }

    return {
      type: "LineString",
      coordinates: geometry.coordinates as [number, number][],
    };
  } catch {
    return { type: "LineString", coordinates: [from, to] };
  }
}

/**
 * Generate great circle arc coordinates between two points.
 * Returns a flat array of [longitude, latitude] tuples.
 * For routes crossing the antimeridian, longitudes are unwrapped to ensure
 * continuity (values may exceed ±180°) so that linear interpolation produces
 * correct intermediate positions instead of jumping across the map.
 */
function generateArcCoordinates(
  from: [number, number],
  to: [number, number],
  npoints: number = 100,
): [number, number][] {
  const geom = generateArcGeometry(from, to, npoints);
  return unwrapArcCoordinates(geom);
}

/**
 * Flatten an arc geometry into a continuous coordinate list,
 * unwrapping longitudes across the antimeridian.
 */
function unwrapArcCoordinates(geometry: ArcGeometry): [number, number][] {
  if (geometry.type === "LineString") {
    return geometry.coordinates;
  }

  // Unwrap longitudes to ensure continuity across the antimeridian.
  // Without unwrapping, linear interpolation between segments ending at ~180°
  // and starting at ~-180° would incorrectly traverse through 0°.
  const result: [number, number][] = [];
  for (const segment of geometry.coordinates) {
    for (const coord of segment) {
      if (result.length === 0) {
        result.push([coord[0], coord[1]]);
        continue;
      }

      const prev = result[result.length - 1];
      let lng = coord[0];
      while (lng - prev[0] > 180) lng -= 360;
      while (lng - prev[0] < -180) lng += 360;
      result.push([lng, coord[1]]);
    }
  }

  return result;
}

/**
 * Normalize route geometry for the active projection.
 * Mercator keeps the dateline split to avoid drawing a line across the full map.
 * Globe should use one continuous line so the antimeridian seam does not show as a gap.
 */
function resolveArcGeometryForProjection(
  geometry: ArcGeometry,
  projectionType: string | null,
): ArcGeometry {
  if (projectionType !== "globe" || geometry.type === "LineString") {
    return geometry;
  }

  return {
    type: "LineString",
    coordinates: unwrapArcCoordinates(geometry),
  };
}

function getProjectionType(
  map: MapLibreGL.Map | null | undefined,
): string | null {
  const projection = map?.getProjection();
  return typeof projection?.type === "string" ? projection.type : null;
}

/**
 * Compute the great-circle distance (in km) between two [lng, lat] points
 * using the Haversine formula. Used for route distance calculation and
 * to weight multi-leg animation durations proportionally.
 */
function haversineDistance(a: [number, number], b: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

type FlightAirportProps = {
  /** IATA airport code (e.g. "TPE", "NRT") — mutually exclusive with longitude/latitude */
  code?: string;
  /** Longitude — use with latitude for custom coordinates */
  longitude?: number;
  /** Latitude — use with longitude for custom coordinates */
  latitude?: number;
  /** Display name override. When using code, auto-resolved from database. */
  name?: string;
  /** Whether to show the airport code/name label (default: false) */
  showLabel?: boolean;
  /** Label position relative to the marker (default: "top") */
  labelPosition?: "top" | "bottom";
  /** Additional CSS classes for the label */
  labelClassName?: string;
  /** Additional CSS classes for the MarkerContent container */
  className?: string;
  /**
   * Custom marker content. When provided, replaces the default black dot marker.
   * Accepts any ReactNode — use mapcn's marker patterns:
   *
   * - Colored dot: `<div className="size-4 rounded-full bg-red-500 border-2 border-white shadow-lg" />`
   * - Icon in circle: `<div className="bg-emerald-500 rounded-full p-1.5 shadow-lg"><Plane className="size-3 text-white" /></div>`
   * - Numbered: `<div className="size-5 rounded-full bg-blue-500 border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-semibold">1</div>`
   * - Pulsing: `<div className="relative flex items-center justify-center"><div className="absolute size-6 rounded-full bg-cyan-500/20 animate-ping" /><div className="size-4 rounded-full bg-cyan-500 border-2 border-white shadow-lg" /></div>`
   *
   * When omitted, uses a theme-aware dot (h-4 w-4) for contrast on light/dark maps.
   */
  markerContent?: ReactNode;
  /** Callback when the airport marker is clicked */
  onClick?: (
    airport: AirportInfo | { longitude: number; latitude: number },
  ) => void;
  /** Optional deduplication key to suppress duplicate markers rendered at the same airport */
  dedupeKey?: string;
  /** Custom content to render inside the marker popup (shown on click) */
  children?: ReactNode;
};

function FlightAirport({
  code,
  longitude: lngProp,
  latitude: latProp,
  name: nameProp,
  showLabel = false,
  labelPosition = "top",
  labelClassName,
  className,
  markerContent,
  onClick,
  dedupeKey,
  children,
}: FlightAirportProps) {
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const { map } = useMap();
  const flightMapTheme = useFlightMapTheme();
  const isVisible = useAirportMarkerVisibility(map, dedupeKey);

  // Resolve coordinates
  const airportInfo = code ? getAirportInfo(code) : undefined;
  const lng = lngProp ?? airportInfo?.longitude;
  const lat = latProp ?? airportInfo?.latitude;
  const displayName = nameProp ?? (airportInfo ? airportInfo.code : undefined);

  if (lng === undefined || lat === undefined) {
    if (code) {
      console.warn(`FlightAirport: Unknown airport code "${code}"`);
    } else {
      console.warn(
        "FlightAirport: Either code or longitude/latitude must be provided",
      );
    }
    return null;
  }

  if (!isVisible) return null;

  const handleClick = () => {
    if (onClick) {
      onClick(airportInfo ?? { longitude: lng, latitude: lat });
    }
    if (children) {
      setIsPopupOpen(!isPopupOpen);
    }
  };

  return (
    <MapMarker longitude={lng} latitude={lat} onClick={handleClick}>
      {/* When markerContent is provided, it replaces the default theme-aware dot */}
      <MarkerContent className={className}>
        {markerContent || (
          <div
            className={cn(
              "relative h-4 w-4 rounded-full border-2 shadow-lg",
              flightMapTheme === "dark"
                ? "border-neutral-700 bg-neutral-100"
                : "border-white bg-neutral-950",
            )}
          />
        )}
        {showLabel && displayName && (
          <MarkerLabel
            position={labelPosition}
            className={cn(
              flightMapTheme === "dark"
                ? "text-neutral-100"
                : "text-neutral-950",
              labelClassName,
            )}
          >
            {displayName}
          </MarkerLabel>
        )}
      </MarkerContent>
      {children && isPopupOpen && (
        <MapPopup
          longitude={lng}
          latitude={lat}
          onClose={() => setIsPopupOpen(false)}
          closeOnClick={false}
          closeButton
        >
          {children}
        </MapPopup>
      )}
    </MapMarker>
  );
}

/** Animation configuration for FlightRoute */
type FlightRouteAnimateConfig = {
  /**
   * Animation duration in milliseconds (default: 4000).
   * Ignored when `progress` is provided (controlled mode).
   */
  duration?: number;
  /**
   * Manual progress value from 0 to 1. When provided, the component
   * switches to controlled mode — no internal animation runs, and the
   * airplane position is derived entirely from this value.
   */
  progress?: number;
  /**
   * Whether the animation loops continuously (default: true).
   * When false, the airplane disappears after reaching the destination.
   */
  loop?: boolean;
  /**
   * Whether the airplane flies back to the origin after reaching the
   * destination, creating a continuous round-trip animation (default: false).
   * The total cycle time equals `duration` (half outbound, half return).
   */
  roundTrip?: boolean;
  /**
   * Custom airplane icon. Defaults to a built-in plane SVG.
   * The icon is auto-rotated via MapLibre `setRotation` to face the
   * direction of travel. Design your icon pointing **up (↑ / north)**
   * for correct alignment.
   */
  icon?: ReactNode;
  /** CSS class applied to the airplane icon wrapper */
  iconClassName?: string;
  /** Airplane icon size in pixels (default: 24) */
  iconSize?: number;
  /** Callback fired on every animation frame with current progress (0-1) */
  onProgress?: (progress: number) => void;
  /** Callback fired when the animation completes one full cycle */
  onComplete?: () => void;
};

type FlightRouteSunEventsConfig = {
  /** Departure time: a Date, ISO string, or Unix milliseconds */
  departure: SunTime;
  /**
   * Time in the air, in minutes. Defaults to the same estimate as the hover
   * tooltip (great-circle distance at 850 km/h).
   */
  durationMinutes?: number;
  /**
   * Sun elevation in degrees that counts as the horizon (default: -0.833,
   * the standard sunrise and sunset). Use about -4 for what passengers see
   * from cruising altitude.
   */
  horizon?: number;
  /** Show a label with the event and time after departure (default: true) */
  showLabel?: boolean;
  /** Additional CSS classes for the event label */
  labelClassName?: string;
  /** Called with the computed events whenever they change */
  onEventsChange?: (events: SunEvent[]) => void;
};

type FlightRouteWindsAloftConfig = {
  /** Forecast moment: a Date, ISO string, or Unix milliseconds (default: now) */
  time?: SunTime;
  /** Pressure level in hPa (default: 250, the core of the jet stream) */
  pressureLevel?: WindPressureLevel;
  /** Cruise true airspeed in knots the times assume (default: 480) */
  cruiseTas?: number;
  /** Points sampled along the route (default: 10) */
  samples?: number;
  /** Called with the outbound and return comparison once it is loaded */
  onWindsChange?: (winds: RouteWindComparison) => void;
};

type FlightRouteProps = {
  /** Origin airport: IATA code or [longitude, latitude] */
  from: AirportRef;
  /** Destination airport: IATA code or [longitude, latitude] */
  to: AirportRef;
  /** Optional unique identifier for this route layer */
  id?: string;
  /**
   * Route line color. When omitted, picks a contrast color for the active map
   * theme (same rules as Map basemap: `html` class or system preference).
   */
  color?: string;
  /** Route line width in pixels (default: 2) */
  width?: number;
  /** Route line opacity from 0 to 1 (default: 0.7) */
  opacity?: number;
  /**
   * Line style preset (default: "solid")
   * - "solid": continuous line
   * - "dash": dashed line (— — —)
   * - "dot": dotted line (· · ·)
   */
  lineStyle?: "solid" | "dash" | "dot";
  /** Number of points to interpolate along the arc (default: 100) */
  npoints?: number;
  /** Whether to render the origin/destination airport markers (default: false) */
  showAirports?: boolean;
  /** Whether to show the airport code label on markers (default: false). Only effective when showAirports is true. */
  showLabel?: boolean;
  /** Additional CSS classes for the airport label */
  labelClassName?: string;
  /**
   * Custom marker content for auto-rendered airport markers.
   * See FlightAirportProps.markerContent for examples.
   */
  markerContent?: ReactNode;
  /** Callback when the route line is clicked */
  onClick?: () => void;
  /** Callback when mouse enters the route line */
  onMouseEnter?: () => void;
  /** Callback when mouse leaves the route line */
  onMouseLeave?: () => void;
  /** Whether the route is interactive (default: true) */
  interactive?: boolean;
  /**
   * Enable flight animation along the route.
   * - `true`: animate with default settings
   * - `FlightRouteAnimateConfig`: animate with custom settings
   * - `false` / `undefined`: no animation (static route)
   */
  animate?: boolean | FlightRouteAnimateConfig;
  /**
   * Whether to show hover effect on the route line (default: true).
   * When enabled, hovering over the route line will:
   * - Thicken the line for visual feedback
   * - Show a tooltip with route information (origin, destination, distance,
   *   estimated flight time, and trip type)
   */
  hoverEffect?: boolean;
  /**
   * Trip type for this route (default: "one-way").
   * - "one-way": one-directional flight, tooltip shows →
   * - "round-trip": bidirectional flight, tooltip shows ↔,
   *   and animation automatically uses roundTrip mode
   */
  tripType?: "one-way" | "round-trip";
  /**
   * Mark where the flight sees the sun rise or set. Pass the departure time
   * (and optionally the flight duration); each crossing of the horizon along
   * the route gets a marker.
   */
  sunEvents?: FlightRouteSunEventsConfig;
  /**
   * Fetch the jet-stream-level wind along the route from Open-Meteo and show
   * the outbound and return tailwind or headwind, with the estimated time
   * difference, in the hover tooltip. `true` uses the current forecast.
   */
  windsAloft?: boolean | FlightRouteWindsAloftConfig;
};

/** Resolve lineStyle preset to a dash array value */
function resolveDashArray(
  lineStyle?: "solid" | "dash" | "dot",
): [number, number] | undefined {
  switch (lineStyle) {
    case "dash":
      return [4, 3];
    case "dot":
      return [1, 2];
    default:
      return undefined;
  }
}

type RouteHoverInfo = {
  fromLabel: string;
  toLabel: string;
  distanceKm: number;
  estimatedHours: number;
  estimatedMinutes: number;
  tripType: string;
  isRoundTrip: boolean;
  fromCode: string;
  toCode: string;
  winds?: RouteWindComparison | null;
};

function formatSignedKnots(knots: number) {
  const rounded = Math.round(knots);
  return `${rounded > 0 ? "+" : rounded < 0 ? "\u2212" : ""}${Math.abs(rounded)} kt`;
}

function windRowHTML(label: string, knots: number, minutes: number) {
  const kind = knots >= 0 ? "tailwind" : "headwind";
  const tone = knots >= 0 ? "text-emerald-600" : "text-rose-600";
  return `<div class="flex items-center justify-between gap-4"><span class="text-muted-foreground">${label}</span><span><span class="${tone}">${formatSignedKnots(knots)}</span> ${kind} &middot; ${formatFlightDuration(Math.round(minutes))}</span></div>`;
}

/** Tooltip rows for the outbound and return winds aloft */
function buildWindTooltipHTML(info: RouteHoverInfo) {
  if (info.winds === undefined) return "";
  if (info.winds === null) {
    return `<div class="mt-1.5 border-t border-border pt-1.5 text-muted-foreground">Loading winds aloft&hellip;</div>`;
  }
  const { outbound, inbound, differenceMinutes } = info.winds;
  const difference = Math.round(differenceMinutes);
  const differenceText =
    difference === 0
      ? "about the same"
      : `${formatFlightDuration(Math.abs(difference))} ${difference > 0 ? "longer" : "shorter"}`;
  return `<div class="mt-1.5 border-t border-border pt-1.5">
    <p class="mb-0.5 font-medium">Winds aloft &middot; ${outbound.cruiseTas} kt TAS</p>
    ${windRowHTML(`${info.fromCode} &rarr; ${info.toCode}`, outbound.meanAlongTrack, outbound.windMinutes)}
    ${windRowHTML(`${info.toCode} &rarr; ${info.fromCode}`, inbound.meanAlongTrack, inbound.windMinutes)}
    <div class="flex items-center justify-between gap-4"><span class="text-muted-foreground">Return</span><span class="font-medium">${differenceText}</span></div>
  </div>`;
}

/** Build HTML content for the route hover tooltip using Tailwind classes only */
function buildRouteTooltipHTML(info: RouteHoverInfo): string {
  const distance = info.distanceKm.toLocaleString("en-US", {
    maximumFractionDigits: 0,
  });
  const time =
    info.estimatedHours > 0
      ? `~${info.estimatedHours}h ${info.estimatedMinutes}m`
      : `~${info.estimatedMinutes}m`;
  const arrow = info.isRoundTrip ? "&harr;" : "&rarr;";

  return `<div class="pointer-events-none min-w-[180px] rounded-md border border-border bg-popover px-3.5 py-2.5 text-xs leading-relaxed text-popover-foreground shadow-md">
  <p class="mb-1 text-xs font-semibold">${info.fromLabel} ${arrow} ${info.toLabel}</p>
  <div class="mt-1 border-t border-border pt-1.5">
    <div class="flex items-center justify-between gap-4"><span class="text-muted-foreground">Distance</span><span>${distance} km</span></div>
    <div class="flex items-center justify-between gap-4"><span class="text-muted-foreground">Est. Time</span><span>${time}</span></div>
    <div class="flex items-center justify-between gap-4"><span class="text-muted-foreground">Type</span><span>${info.tripType}</span></div>
  </div>
  ${buildWindTooltipHTML(info)}
</div>`;
}

/** Approximate block time at an 850 km/h average cruising speed */
function estimateFlightMinutes(distanceKm: number) {
  return Math.round((distanceKm / 850) * 60);
}

function formatFlightDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

type RouteSunEventsOptions = Omit<FlightSunEventsOptions, "durationMinutes"> & {
  /** Time in the air in minutes (default: estimated from distance) */
  durationMinutes?: number;
  /** Points sampled along the great circle (default: 100) */
  npoints?: number;
};

/**
 * Sunrises and sunsets seen on a great-circle flight between two airports,
 * flown at constant speed from `departure`.
 */
function getRouteSunEvents(
  from: AirportRef,
  to: AirportRef,
  { npoints = 100, durationMinutes, ...options }: RouteSunEventsOptions,
): SunEvent[] {
  const fromCoords = resolveAirport(from);
  const toCoords = resolveAirport(to);
  return getFlightSunEvents(
    generateArcCoordinates(fromCoords, toCoords, npoints),
    {
      ...options,
      durationMinutes:
        durationMinutes ??
        estimateFlightMinutes(haversineDistance(fromCoords, toCoords)),
    },
  );
}

function SunEventGlyph({ type }: { type: SunEvent["type"] }) {
  // Half sun on a horizon line; the arrow points up for sunrise.
  return (
    <svg aria-hidden="true" width={26} height={26} viewBox="0 0 26 26">
      <circle
        cx="13"
        cy="13"
        r="12"
        fill="#fff"
        stroke="#f59e0b"
        strokeWidth="1.5"
      />
      <path d="M7.5 16a5.5 5.5 0 0 1 11 0Z" fill="#f59e0b" />
      <line
        x1="5"
        y1="16.5"
        x2="21"
        y2="16.5"
        stroke="#0f172a"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d={
          type === "sunrise"
            ? "M13 4.5v4M11 6.5l2-2 2 2"
            : "M13 4.5v4M11 6.5l2 2 2-2"
        }
        fill="none"
        stroke="#0f172a"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FlightSunEventMarkers({
  path,
  config,
  fallbackMinutes,
}: {
  path: [number, number][];
  config: FlightRouteSunEventsConfig;
  fallbackMinutes: number;
}) {
  const departureValue =
    config.departure instanceof Date
      ? config.departure.getTime()
      : config.departure;
  const durationMinutes = config.durationMinutes ?? fallbackMinutes;
  const { horizon } = config;

  const events = useMemo(() => {
    try {
      return getFlightSunEvents(path, {
        departure: departureValue,
        durationMinutes,
        horizon,
      });
    } catch (error) {
      console.warn(error);
      return [];
    }
  }, [path, departureValue, durationMinutes, horizon]);

  const onEventsChangeRef = useRef(config.onEventsChange);
  useEffect(() => {
    onEventsChangeRef.current = config.onEventsChange;
  });
  useEffect(() => {
    onEventsChangeRef.current?.(events);
  }, [events]);

  const showLabel = config.showLabel ?? true;

  return (
    <>
      {events.map((event) => (
        <MapMarker
          key={`${event.type}-${event.progress.toFixed(4)}`}
          longitude={event.coordinates[0]}
          latitude={event.coordinates[1]}
        >
          <MarkerContent className="cursor-default">
            <SunEventGlyph type={event.type} />
            {showLabel && (
              <MarkerLabel
                position="bottom"
                className={cn(
                  "rounded-sm bg-white/90 px-1.5 py-0.5 text-slate-900 shadow-sm",
                  config.labelClassName,
                )}
              >
                {event.type === "sunrise" ? "Sunrise" : "Sunset"} ·{" "}
                {formatFlightDuration(event.minutesAfterDeparture)} ·{" "}
                {event.side}
              </MarkerLabel>
            )}
          </MarkerContent>
        </MapMarker>
      ))}
    </>
  );
}

/**
 * Outbound and return winds aloft for a route: undefined when off, null while
 * loading or after an error.
 */
function useRouteWindsAloft(
  fromCoords: [number, number] | null,
  toCoords: [number, number] | null,
  config: boolean | FlightRouteWindsAloftConfig | undefined,
) {
  const enabled = !!config;
  const options = typeof config === "object" ? config : {};
  const { pressureLevel, cruiseTas, samples } = options;
  const timeValue =
    options.time instanceof Date ? options.time.getTime() : options.time;
  // The forecast is hourly, so only a new hour needs a new request.
  const hour =
    timeValue === undefined
      ? undefined
      : Math.round(new Date(timeValue).getTime() / 3_600_000);
  const routeKey =
    fromCoords && toCoords
      ? `${fromCoords.join(",")};${toCoords.join(",")}`
      : "";

  const onWindsChangeRef = useRef(options.onWindsChange);
  useEffect(() => {
    onWindsChangeRef.current = options.onWindsChange;
  });

  const [result, setResult] = useState<{
    key: string;
    winds: RouteWindComparison | null;
  } | null>(null);
  const requestKey = `${routeKey}|${hour}|${pressureLevel}|${cruiseTas}|${samples}`;

  useEffect(() => {
    if (!enabled || !routeKey || (hour !== undefined && Number.isNaN(hour)))
      return;
    const [a, b] = routeKey
      .split(";")
      .map((pair) => pair.split(",").map(Number) as [number, number]);
    const controller = new AbortController();
    compareRouteWinds(a, b, {
      time: hour === undefined ? undefined : new Date(hour * 3_600_000),
      pressureLevel,
      cruiseTas,
      samples,
      signal: controller.signal,
    })
      .then((winds) => {
        setResult({ key: requestKey, winds });
        onWindsChangeRef.current?.(winds);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.warn("FlightRoute windsAloft:", error);
      });
    return () => controller.abort();
  }, [enabled, routeKey, hour, pressureLevel, cruiseTas, samples, requestKey]);

  if (!enabled) return undefined;
  return result?.key === requestKey ? result.winds : null;
}

/** Compute hover info for a flight route */
function computeRouteHoverInfo(
  from: AirportRef,
  to: AirportRef,
  fromCoords: [number, number],
  toCoords: [number, number],
  tripType?: "one-way" | "round-trip",
): RouteHoverInfo {
  const fromInfo = typeof from === "string" ? getAirportInfo(from) : null;
  const toInfo = typeof to === "string" ? getAirportInfo(to) : null;

  const fromLabel = fromInfo
    ? `${fromInfo.city} (${fromInfo.code})`
    : `${fromCoords[1].toFixed(2)}\u00b0, ${fromCoords[0].toFixed(2)}\u00b0`;
  const toLabel = toInfo
    ? `${toInfo.city} (${toInfo.code})`
    : `${toCoords[1].toFixed(2)}\u00b0, ${toCoords[0].toFixed(2)}\u00b0`;

  const distanceKm = haversineDistance(fromCoords, toCoords);
  const totalMinutes = estimateFlightMinutes(distanceKm);
  const estimatedHours = Math.floor(totalMinutes / 60);
  const estimatedMinutes = totalMinutes % 60;

  const isRoundTrip = tripType === "round-trip";

  return {
    fromLabel,
    toLabel,
    distanceKm,
    estimatedHours,
    estimatedMinutes,
    tripType: isRoundTrip ? "Round Trip" : "One-way",
    isRoundTrip,
    fromCode: fromInfo?.code ?? "A",
    toCode: toInfo?.code ?? "B",
  };
}

function FlightRoute({
  from,
  to,
  id: propId,
  color,
  width = 2,
  opacity = 0.7,
  lineStyle = "solid",
  npoints = 100,
  showAirports = false,
  showLabel = false,
  labelClassName,
  markerContent,
  onClick,
  onMouseEnter,
  onMouseLeave,
  interactive = true,
  animate,
  hoverEffect = true,
  tripType,
  sunEvents,
  windsAloft,
}: FlightRouteProps) {
  const { map, isLoaded } = useMap();
  const flightMapTheme = useFlightMapTheme();
  const resolvedRouteColor =
    color ??
    (flightMapTheme === "dark"
      ? FLIGHT_ROUTE_COLOR_DARK
      : FLIGHT_ROUTE_COLOR_LIGHT);
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `flight-route-source-${id}`;
  const layerId = `flight-route-layer-${id}`;
  const projectionType = useSyncExternalStore<string | null>(
    useCallback(
      (onStoreChange) => {
        if (!map) return () => {};

        map.on("projectiontransition", onStoreChange);
        map.on("styledata", onStoreChange);

        return () => {
          map.off("projectiontransition", onStoreChange);
          map.off("styledata", onStoreChange);
        };
      },
      [map],
    ),
    () => getProjectionType(map),
    () => null,
  );

  // Normalize animate prop — auto-inject roundTrip from tripType
  const animateConfig = useMemo<FlightRouteAnimateConfig | null>(() => {
    if (!animate) return null;
    const base: FlightRouteAnimateConfig =
      animate === true ? {} : { ...animate };
    // tripType drives roundTrip unless explicitly overridden in animate config
    if (tripType === "round-trip" && base.roundTrip === undefined) {
      base.roundTrip = true;
    }
    return base;
  }, [animate, tripType]);

  // Resolve dash array from lineStyle preset
  const resolvedDash = useMemo(() => resolveDashArray(lineStyle), [lineStyle]);

  // Resolve coordinates — use value-based keys to avoid unnecessary recalculation
  // when coordinate arrays are recreated with the same values on parent re-renders
  const fromKey = normalizeAirportRefKey(from);
  const fromCoords = useMemo(() => safeResolveAirport(fromKey), [fromKey]);

  const toKey = normalizeAirportRefKey(to);
  const toCoords = useMemo(() => safeResolveAirport(toKey), [toKey]);

  const fromDedupeKey = fromKey;
  const toDedupeKey = toKey;

  // Generate the base arc geometry before projection-specific normalization.
  const arcGeometry = useMemo(() => {
    if (!fromCoords || !toCoords) return null;
    return generateArcGeometry(fromCoords, toCoords, npoints);
  }, [fromCoords, toCoords, npoints]);
  const renderedArcGeometry = useMemo(() => {
    if (!arcGeometry) return null;
    return resolveArcGeometryForProjection(arcGeometry, projectionType);
  }, [arcGeometry, projectionType]);

  // Store callbacks in refs to avoid effect re-runs
  const onClickRef = useRef(onClick);
  const onMouseEnterRef = useRef(onMouseEnter);
  const onMouseLeaveRef = useRef(onMouseLeave);
  useEffect(() => {
    onClickRef.current = onClick;
    onMouseEnterRef.current = onMouseEnter;
    onMouseLeaveRef.current = onMouseLeave;
  });

  const winds = useRouteWindsAloft(fromCoords, toCoords, windsAloft);

  // Compute route info for hover tooltip
  const routeInfo = useMemo<RouteHoverInfo | null>(() => {
    if (!fromCoords || !toCoords) return null;
    return {
      ...computeRouteHoverInfo(from, to, fromCoords, toCoords, tripType),
      winds,
    };
  }, [fromCoords, toCoords, from, to, tripType, winds]);

  // Store mutable values in refs so the hover effect doesn't need to re-attach
  const widthRef = useRef(width);
  const opacityRef = useRef(opacity);
  const routeInfoRef = useRef(routeInfo);
  const hoverEffectRef = useRef(hoverEffect);
  useEffect(() => {
    widthRef.current = width;
    opacityRef.current = opacity;
    routeInfoRef.current = routeInfo;
    hoverEffectRef.current = hoverEffect;
  });

  // Add source and layer on mount
  useEffect(() => {
    if (!isLoaded || !map) return;

    map.addSource(sourceId, {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: [] },
      },
    });

    const paint: Record<string, unknown> = {
      "line-width": width,
      "line-opacity": opacity,
      "line-color": resolvedRouteColor,
    };

    if (resolvedDash) {
      paint["line-dasharray"] = resolvedDash;
    }

    map.addLayer({
      id: layerId,
      type: "line",
      source: sourceId,
      layout: {
        "line-join": "round",
        "line-cap": resolvedDash ? "butt" : "round",
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      paint: paint as any,
    });

    return () => {
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, map]);

  // Update coordinates when they change
  useEffect(() => {
    if (!isLoaded || !map || !renderedArcGeometry) return;

    const source = map.getSource(sourceId) as MapLibreGL.GeoJSONSource;
    if (source) {
      source.setData({
        type: "Feature",
        properties: {},
        geometry: renderedArcGeometry,
      });
    }
  }, [isLoaded, map, renderedArcGeometry, sourceId]);

  // Update paint properties when they change
  useEffect(() => {
    if (!isLoaded || !map || !map.getLayer(layerId)) return;

    map.setPaintProperty(layerId, "line-color", resolvedRouteColor);
    map.setPaintProperty(layerId, "line-dasharray", resolvedDash ?? undefined);
    map.setPaintProperty(layerId, "line-width", width);
    map.setPaintProperty(layerId, "line-opacity", opacity);
    map.setLayoutProperty(layerId, "line-cap", resolvedDash ? "butt" : "round");
  }, [
    isLoaded,
    map,
    layerId,
    resolvedRouteColor,
    width,
    opacity,
    resolvedDash,
  ]);

  // Handle click and hover events (with hover effect: line thickening + tooltip)
  useEffect(() => {
    if (!isLoaded || !map || !interactive) return;

    // Create a reusable tooltip popup for this route
    const tooltip = new MapLibreGL.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 15,
      className:
        "[&_.maplibregl-popup-content]:!rounded-none [&_.maplibregl-popup-content]:!bg-transparent [&_.maplibregl-popup-content]:!p-0 [&_.maplibregl-popup-content]:!shadow-none [&_.maplibregl-popup-tip]:!hidden",
    }).setMaxWidth("none");

    const handleClick = () => onClickRef.current?.();

    const handleMouseEnter = (e: MapLibreGL.MapLayerMouseEvent & object) => {
      map.getCanvas().style.cursor = "pointer";

      if (hoverEffectRef.current && map.getLayer(layerId)) {
        // Thicken the line
        map.setPaintProperty(
          layerId,
          "line-width",
          Math.max(widthRef.current * 2.5, widthRef.current + 2),
        );
        map.setPaintProperty(layerId, "line-opacity", 1);
      }

      // Show tooltip with route info
      const info = routeInfoRef.current;
      if (hoverEffectRef.current && info) {
        tooltip
          .setLngLat(e.lngLat)
          .setHTML(buildRouteTooltipHTML(info))
          .addTo(map);
      }

      onMouseEnterRef.current?.();
    };

    const handleMouseMove = (e: MapLibreGL.MapLayerMouseEvent & object) => {
      if (tooltip.isOpen()) {
        tooltip.setLngLat(e.lngLat);
      }
    };

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = "";

      if (hoverEffectRef.current && map.getLayer(layerId)) {
        // Restore original line width and opacity
        map.setPaintProperty(layerId, "line-width", widthRef.current);
        map.setPaintProperty(layerId, "line-opacity", opacityRef.current);
      }

      // Hide tooltip
      tooltip.remove();

      onMouseLeaveRef.current?.();
    };

    map.on("click", layerId, handleClick);
    map.on("mouseenter", layerId, handleMouseEnter);
    map.on("mousemove", layerId, handleMouseMove);
    map.on("mouseleave", layerId, handleMouseLeave);

    return () => {
      map.off("click", layerId, handleClick);
      map.off("mouseenter", layerId, handleMouseEnter);
      map.off("mousemove", layerId, handleMouseMove);
      map.off("mouseleave", layerId, handleMouseLeave);
      tooltip.remove();
    };
  }, [isLoaded, map, layerId, interactive]);

  // Depend on whether sun events are on, not on the config object, which is
  // usually recreated every render.
  const hasSunEvents = !!sunEvents;
  const sunPath = useMemo(() => {
    if (!hasSunEvents || !arcGeometry) return null;
    return unwrapArcCoordinates(arcGeometry);
  }, [hasSunEvents, arcGeometry]);

  if (!fromCoords || !toCoords) return null;

  return (
    <>
      {sunEvents && sunPath && routeInfo && (
        <FlightSunEventMarkers
          path={sunPath}
          config={sunEvents}
          fallbackMinutes={
            routeInfo.estimatedHours * 60 + routeInfo.estimatedMinutes
          }
        />
      )}
      {showAirports && (
        <>
          {typeof from === "string" ? (
            <FlightAirport
              code={from}
              markerContent={markerContent}
              showLabel={showLabel}
              labelClassName={labelClassName}
              dedupeKey={fromDedupeKey}
            />
          ) : (
            <FlightAirport
              longitude={from[0]}
              latitude={from[1]}
              markerContent={markerContent}
              showLabel={false}
              dedupeKey={fromDedupeKey}
            />
          )}
          {typeof to === "string" ? (
            <FlightAirport
              code={to}
              markerContent={markerContent}
              showLabel={showLabel}
              labelClassName={labelClassName}
              dedupeKey={toDedupeKey}
            />
          ) : (
            <FlightAirport
              longitude={to[0]}
              latitude={to[1]}
              markerContent={markerContent}
              showLabel={false}
              dedupeKey={toDedupeKey}
            />
          )}
        </>
      )}
      {animateConfig && fromCoords && toCoords && (
        <FlightAnimationMarker
          fromCoords={fromCoords}
          toCoords={toCoords}
          npoints={npoints}
          config={animateConfig}
        />
      )}
    </>
  );
}

type FlightRouteData = {
  /** Origin airport: IATA code or [longitude, latitude] */
  from: AirportRef;
  /** Destination airport: IATA code or [longitude, latitude] */
  to: AirportRef;
  /** Route line color override */
  color?: string;
  /** Route line width override */
  width?: number;
  /** Route line opacity override */
  opacity?: number;
  /** Line style override: "solid", "dash", or "dot" */
  lineStyle?: "solid" | "dash" | "dot";
  /** Override hover effect for this specific route */
  hoverEffect?: boolean;
  /** Trip type for this specific route ("one-way" or "round-trip") */
  tripType?: "one-way" | "round-trip";
  /** Callback when this route line is clicked */
  onClick?: () => void;
  /** Callback when mouse enters this route line */
  onMouseEnter?: () => void;
  /** Callback when mouse leaves this route line */
  onMouseLeave?: () => void;
  /** Override interactive setting for this specific route */
  interactive?: boolean;
  /**
   * Animation override for this specific route.
   * - `true`: animate with default settings
   * - `FlightRouteAnimateConfig`: animate with custom settings
   * - `false`: disable animation for this route
   * - `undefined`: use the parent FlightRoutes default
   */
  animate?: boolean | FlightRouteAnimateConfig;
};

type FlightRoutesProps = {
  /** Array of route data */
  routes: readonly FlightRouteData[];
  /** Default route line color; when omitted, uses theme-aware stroke (see FlightRoute `color`). */
  color?: string;
  /** Default route line width (default: 2) */
  width?: number;
  /** Default route line opacity (default: 0.7) */
  opacity?: number;
  /**
   * Default line style for all routes (default: "solid")
   * - "solid": continuous line
   * - "dash": dashed line (— — —)
   * - "dot": dotted line (· · ·)
   */
  lineStyle?: "solid" | "dash" | "dot";
  /** Number of arc interpolation points per route (default: 100) */
  npoints?: number;
  /** Whether to render airport markers at all endpoints (default: false) */
  showAirports?: boolean;
  /** Whether to show the airport code label on markers (default: false). Only effective when showAirports is true. */
  showLabel?: boolean;
  /** Additional CSS classes for the airport label */
  labelClassName?: string;
  /**
   * Custom marker content for auto-rendered airport markers.
   * When provided, replaces the default black dot. See FlightAirportProps.markerContent for examples.
   */
  markerContent?: ReactNode;
  /** Whether routes are interactive (default: true) */
  interactive?: boolean;
  /** Whether to show hover effect on route lines (default: true) */
  hoverEffect?: boolean;
  /**
   * Default trip type for all routes (default: "one-way").
   * Can be overridden per-route in the route data.
   */
  tripType?: "one-way" | "round-trip";
  /**
   * Callback when any route line is clicked.
   * Receives the route index and the route data object.
   * Per-route `onClick` in `FlightRouteData` takes precedence when set.
   */
  onClick?: (routeIndex: number, route: FlightRouteData) => void;
  /**
   * Callback when mouse enters any route line.
   * Receives the route index and the route data object.
   * Per-route `onMouseEnter` in `FlightRouteData` takes precedence when set.
   */
  onMouseEnter?: (routeIndex: number, route: FlightRouteData) => void;
  /**
   * Callback when mouse leaves any route line.
   * Receives the route index and the route data object.
   * Per-route `onMouseLeave` in `FlightRouteData` takes precedence when set.
   */
  onMouseLeave?: (routeIndex: number, route: FlightRouteData) => void;
  /**
   * Enable flight animation for all routes.
   * - `true`: animate with default settings
   * - `FlightRouteAnimateConfig`: animate with custom settings
   * - `false` / `undefined`: no animation (static routes)
   */
  animate?: boolean | FlightRouteAnimateConfig;
};

function FlightRoutes({
  routes,
  color,
  width = 2,
  opacity = 0.7,
  lineStyle = "solid",
  npoints = 100,
  showAirports = false,
  showLabel = false,
  labelClassName,
  markerContent,
  interactive = true,
  hoverEffect = true,
  tripType = "one-way",
  onClick,
  onMouseEnter,
  onMouseLeave,
  animate,
}: FlightRoutesProps) {
  // Collect unique airports for rendering when showAirports is true
  const uniqueAirports = useMemo(() => {
    if (!showAirports) return [];
    const seen = new Set<string>();
    const result: AirportRef[] = [];

    for (const route of routes) {
      const fromKey =
        typeof route.from === "string" ? route.from : route.from.join(",");
      const toKey =
        typeof route.to === "string" ? route.to : route.to.join(",");

      if (!seen.has(fromKey)) {
        seen.add(fromKey);
        result.push(route.from);
      }
      if (!seen.has(toKey)) {
        seen.add(toKey);
        result.push(route.to);
      }
    }

    return result;
  }, [routes, showAirports]);

  return (
    <>
      {routes.map((route, index) => (
        <FlightRoute
          key={`${typeof route.from === "string" ? route.from : route.from.join(",")}-${typeof route.to === "string" ? route.to : route.to.join(",")}-${index}`}
          from={route.from}
          to={route.to}
          color={route.color ?? color}
          width={route.width ?? width}
          opacity={route.opacity ?? opacity}
          lineStyle={route.lineStyle ?? lineStyle}
          npoints={npoints}
          interactive={route.interactive ?? interactive}
          hoverEffect={route.hoverEffect ?? hoverEffect}
          tripType={route.tripType ?? tripType}
          animate={route.animate ?? animate}
          onClick={
            route.onClick ?? (onClick ? () => onClick(index, route) : undefined)
          }
          onMouseEnter={
            route.onMouseEnter ??
            (onMouseEnter ? () => onMouseEnter(index, route) : undefined)
          }
          onMouseLeave={
            route.onMouseLeave ??
            (onMouseLeave ? () => onMouseLeave(index, route) : undefined)
          }
          showAirports={false}
        />
      ))}
      {showAirports &&
        uniqueAirports.map((airport) =>
          typeof airport === "string" ? (
            <FlightAirport
              key={airport}
              code={airport}
              markerContent={markerContent}
              showLabel={showLabel}
              labelClassName={labelClassName}
              dedupeKey={normalizeAirportRefKey(airport)}
            />
          ) : (
            <FlightAirport
              key={airport.join(",")}
              longitude={airport[0]}
              latitude={airport[1]}
              markerContent={markerContent}
              showLabel={false}
              dedupeKey={normalizeAirportRefKey(airport)}
            />
          ),
        )}
    </>
  );
}

type FlightMultiRouteProps = {
  /**
   * Ordered list of waypoints (airports) defining the multi-leg route.
   * Must contain at least 2 entries.
   * Example: `["TPE", "NRT", "LAX"]` renders TPE→NRT and NRT→LAX.
   */
  waypoints: readonly AirportRef[];
  /** Optional unique identifier prefix for route layers */
  id?: string;
  /** Route line color; when omitted, uses theme-aware stroke (see FlightRoute `color`). */
  color?: string;
  /** Route line width in pixels (default: 2) */
  width?: number;
  /** Route line opacity from 0 to 1 (default: 0.7) */
  opacity?: number;
  /**
   * Line style preset (default: "solid")
   * - "solid": continuous line
   * - "dash": dashed line (— — —)
   * - "dot": dotted line (· · ·)
   */
  lineStyle?: "solid" | "dash" | "dot";
  /** Number of arc interpolation points per leg (default: 100) */
  npoints?: number;
  /** Whether to render airport markers at each waypoint (default: false) */
  showAirports?: boolean;
  /** Whether to show the airport code label on markers (default: false). Only effective when showAirports is true. */
  showLabel?: boolean;
  /** Additional CSS classes for the airport label */
  labelClassName?: string;
  /**
   * Custom marker content for auto-rendered airport markers.
   * See FlightAirportProps.markerContent for examples.
   */
  markerContent?: ReactNode;
  /**
   * Custom marker content for intermediate (stopover) airports.
   * When provided, stopover airports use this marker instead of markerContent.
   * Useful for visually distinguishing origin/destination from transfer points.
   */
  stopoverMarkerContent?: ReactNode;
  /** Callback when any leg line is clicked, receives leg index */
  onLegClick?: (legIndex: number) => void;
  /** Whether routes are interactive (default: true) */
  interactive?: boolean;
  /**
   * Enable flight animation across all legs sequentially.
   * A single airplane flies from the first waypoint through each intermediate
   * stop to the last waypoint, with speed proportional to leg distance.
   * - `true`: animate with default settings
   * - `FlightRouteAnimateConfig`: animate with custom settings
   * - `false` / `undefined`: no animation (static routes)
   */
  animate?: boolean | FlightRouteAnimateConfig;
  /** Whether to show hover effect on route lines (default: true) */
  hoverEffect?: boolean;
  /**
   * Trip type for hover tooltip display on each leg (default: "one-way").
   */
  tripType?: "one-way" | "round-trip";
};

function FlightMultiRoute({
  waypoints,
  id: propId,
  color,
  width = 2,
  opacity = 0.7,
  lineStyle = "solid",
  npoints = 100,
  showAirports = false,
  showLabel = false,
  labelClassName,
  markerContent,
  stopoverMarkerContent,
  onLegClick,
  interactive = true,
  animate,
  hoverEffect = true,
  tripType = "one-way",
}: FlightMultiRouteProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const flightMapTheme = useFlightMapTheme();

  // Normalize animate prop
  const animateConfig = useMemo<FlightRouteAnimateConfig | null>(() => {
    if (!animate) return null;
    if (animate === true) return {};
    return animate;
  }, [animate]);

  // Resolve all waypoint coordinates for animation
  // Use value-based key to avoid recalculation when arrays are recreated with same values
  const waypointsKey = waypoints
    .map((wp) => (typeof wp === "string" ? wp : `${wp[0]},${wp[1]}`))
    .join("|");
  const waypointCoords = useMemo(() => {
    if (waypoints.length < 2) return null;
    try {
      return waypoints.map((wp) => resolveAirport(wp));
    } catch (e) {
      console.warn(e);
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waypointsKey]);

  if (waypoints.length < 2) {
    console.warn("FlightMultiRoute requires at least 2 waypoints");
    return null;
  }

  // Build legs: pairs of consecutive waypoints
  const legs: { from: AirportRef; to: AirportRef }[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    legs.push({ from: waypoints[i], to: waypoints[i + 1] });
  }

  return (
    <>
      {/* Render each leg as a FlightRoute */}
      {legs.map((leg, index) => (
        <FlightRoute
          key={`${id}-leg-${index}`}
          id={`${id}-leg-${index}`}
          from={leg.from}
          to={leg.to}
          color={color}
          width={width}
          opacity={opacity}
          lineStyle={lineStyle}
          npoints={npoints}
          interactive={interactive}
          hoverEffect={hoverEffect}
          tripType={tripType}
          showAirports={false}
          onClick={onLegClick ? () => onLegClick(index) : undefined}
        />
      ))}
      {/* Render airport markers at each waypoint */}
      {showAirports &&
        waypoints.map((wp, index) => {
          const isEndpoint = index === 0 || index === waypoints.length - 1;
          const marker =
            !isEndpoint && stopoverMarkerContent !== undefined ? (
              stopoverMarkerContent
            ) : !isEndpoint ? (
              <div
                className={cn(
                  "relative h-2.5 w-2.5 rounded-full border-2 shadow-lg",
                  flightMapTheme === "dark"
                    ? "border-neutral-700 bg-neutral-100"
                    : "border-white bg-neutral-950",
                )}
              />
            ) : (
              markerContent
            );

          return typeof wp === "string" ? (
            <FlightAirport
              key={`${id}-wp-${wp}-${index}`}
              code={wp}
              markerContent={marker}
              showLabel={showLabel}
              labelClassName={labelClassName}
              dedupeKey={normalizeAirportRefKey(wp)}
            />
          ) : (
            <FlightAirport
              key={`${id}-wp-${wp.join(",")}-${index}`}
              longitude={wp[0]}
              latitude={wp[1]}
              markerContent={marker}
              showLabel={false}
              dedupeKey={normalizeAirportRefKey(wp)}
            />
          );
        })}
      {/* Animation marker across all legs */}
      {animateConfig && waypointCoords && waypointCoords.length >= 2 && (
        <FlightMultiLegAnimationMarker
          waypointCoords={waypointCoords}
          npoints={npoints}
          config={animateConfig}
        />
      )}
    </>
  );
}

/** Default airplane SVG icon (points north / ↑) */
function DefaultAirplaneIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Cached cumulative arc lengths, keyed by coordinate array identity.
 * Coordinate arrays are memoized by the animation markers, so the cache is
 * computed once per route and reused on every animation frame.
 */
const cumulativeArcLengths = new WeakMap<[number, number][], number[]>();

function getCumulativeArcLengths(coords: [number, number][]): number[] {
  let lengths = cumulativeArcLengths.get(coords);
  if (!lengths) {
    lengths = new Array<number>(coords.length).fill(0);
    for (let i = 1; i < coords.length; i += 1) {
      lengths[i] = lengths[i - 1] + haversineDistance(coords[i - 1], coords[i]);
    }
    cumulativeArcLengths.set(coords, lengths);
  }
  return lengths;
}

/**
 * Interpolate a position along coordinates at progress t (0-1).
 * Parameterized by arc length so the aircraft moves at constant speed even
 * when vertices are unevenly spaced — the antimeridian seam points inserted
 * by generateArcGeometry create zero- and half-length segments that would
 * otherwise make index-based interpolation visibly stall mid-flight.
 */
function interpolatePosition(
  coords: [number, number][],
  t: number,
): [number, number] {
  if (coords.length === 0) return [0, 0];
  if (t <= 0) return coords[0];
  if (t >= 1) return coords[coords.length - 1];

  const cumulative = getCumulativeArcLengths(coords);
  const total = cumulative[cumulative.length - 1];

  // Degenerate path (all points identical) — fall back to index spacing.
  if (total <= Number.EPSILON) {
    const exactIndex = t * (coords.length - 1);
    const i = Math.min(Math.floor(exactIndex), coords.length - 2);
    const frac = exactIndex - i;
    const a = coords[i];
    const b = coords[i + 1];
    return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
  }

  const target = t * total;
  // Binary search for the first vertex at or beyond the target distance.
  // Because cumulative[low - 1] < target <= cumulative[low], the segment
  // span is always positive — zero-length segments are skipped naturally.
  let low = 1;
  let high = coords.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (cumulative[mid] < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  const i = low - 1;
  const span = cumulative[low] - cumulative[i];
  const frac = span > 0 ? (target - cumulative[i]) / span : 0;
  const a = coords[i];
  const b = coords[low];
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

/** Normalize longitude into the canonical [-180, 180] range for MapLibre and turf APIs. */
function normalizeLongitude(lng: number): number {
  let normalized = ((((lng + 180) % 360) + 360) % 360) - 180;
  if (normalized === -180 && lng > 0) {
    normalized = 180;
  }
  return normalized;
}

/** Normalize a coordinate tuple before passing it to MapLibre or turf calculations. */
function normalizeLngLat(coord: [number, number]): [number, number] {
  return [normalizeLongitude(coord[0]), coord[1]];
}

/**
 * Calculate airplane rotation (degrees CW from map-up, 0-360).
 * Prefer screen-space tangent so the icon follows the visible arc under globe
 * and other non-linear projections; fall back to geographic bearing.
 */
function calculateMarkerRotation(
  map: MapLibreGL.Map | null,
  from: [number, number],
  to: [number, number],
): number {
  const normalizedFrom = normalizeLngLat(from);
  const normalizedTo = normalizeLngLat(to);

  // Unwrap `to` relative to `from` so the pair stays continuous across the
  // antimeridian — projecting independently normalized points puts them in
  // different world copies and momentarily flips the computed heading.
  let continuousToLng = normalizedTo[0];
  while (continuousToLng - normalizedFrom[0] > 180) continuousToLng -= 360;
  while (continuousToLng - normalizedFrom[0] < -180) continuousToLng += 360;
  const continuousTo: [number, number] = [continuousToLng, normalizedTo[1]];

  // The marker uses map rotation alignment, which subtracts the map's
  // bearing, so a screen-space angle gets the bearing added back. On a
  // pitched map the screen tangent is foreshortened; the geographic bearing
  // is the right in-plane angle there.
  if (map && map.getPitch() < 1) {
    const mapBearing = map.getBearing();
    try {
      const fromPoint = map.project(normalizedFrom);
      const toPoint = map.project(continuousTo);
      const dx = toPoint.x - fromPoint.x;
      const dy = toPoint.y - fromPoint.y;

      if (
        Number.isFinite(dx) &&
        Number.isFinite(dy) &&
        (dx !== 0 || dy !== 0)
      ) {
        const degrees = (Math.atan2(dx, -dy) * 180) / Math.PI + mapBearing;
        return ((degrees % 360) + 360) % 360;
      }
    } catch {
      // Fall back to geographic bearing when projection data is unavailable.
    }
  }

  const b = bearing(normalizedFrom, normalizedTo);
  return ((b % 360) + 360) % 360;
}

/**
 * Internal component: renders the animated airplane marker along an arc.
 * Used by FlightRoute when `animate` is enabled — not exported.
 */
function FlightAnimationMarker({
  fromCoords,
  toCoords,
  npoints,
  config,
}: {
  fromCoords: [number, number];
  toCoords: [number, number];
  npoints: number;
  config: FlightRouteAnimateConfig;
}) {
  const { map } = useMap();
  const markerRef = useRef<MapLibreGL.Marker | null>(null);
  const markerElRef = useRef<HTMLDivElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const [markerEl, setMarkerEl] = useState<HTMLDivElement | null>(null);

  const {
    duration = 4000,
    progress: controlledProgress,
    loop = true,
    roundTrip = false,
    icon,
    iconClassName,
    iconSize = 24,
    onProgress,
    onComplete,
  } = config;

  const isControlled = controlledProgress !== undefined;

  const onProgressRef = useRef(onProgress);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onProgressRef.current = onProgress;
    onCompleteRef.current = onComplete;
  });

  // Generate arc coordinates for the outbound path
  const arcCoords = useMemo(
    () => generateArcCoordinates(fromCoords, toCoords, npoints),
    [fromCoords, toCoords, npoints],
  );

  // For roundTrip, pre-compute the reversed return path
  const returnArcCoords = useMemo(() => {
    if (!roundTrip) return null;
    return generateArcCoordinates(toCoords, fromCoords, npoints);
  }, [roundTrip, toCoords, fromCoords, npoints]);

  // Update marker position & rotation for a given raw progress t (0-1)
  const updateMarker = useCallback(
    (t: number) => {
      if (!arcCoords || arcCoords.length < 2 || !markerRef.current) return;

      let coords: [number, number][];
      let segmentT: number;

      if (roundTrip && returnArcCoords && returnArcCoords.length >= 2) {
        // First half (0-0.5): outbound, second half (0.5-1): return
        if (t <= 0.5) {
          coords = arcCoords;
          segmentT = t * 2; // map 0-0.5 → 0-1
        } else {
          coords = returnArcCoords;
          segmentT = (t - 0.5) * 2; // map 0.5-1 → 0-1
        }
      } else {
        coords = arcCoords;
        segmentT = t;
      }

      const pos = interpolatePosition(coords, segmentT);
      markerRef.current.setLngLat(normalizeLngLat(pos));

      // Look slightly ahead for bearing; fall back to looking behind at segment end
      const lookAhead = Math.min(segmentT + 0.005, 1);
      const nextPos = interpolatePosition(coords, lookAhead);
      if (pos[0] !== nextPos[0] || pos[1] !== nextPos[1]) {
        const deg = calculateMarkerRotation(map, pos, nextPos);
        markerRef.current.setRotation(deg);
      } else {
        // At segment end, look backward to maintain correct heading
        const lookBehind = Math.max(segmentT - 0.005, 0);
        const prevPos = interpolatePosition(coords, lookBehind);
        if (prevPos[0] !== pos[0] || prevPos[1] !== pos[1]) {
          const deg = calculateMarkerRotation(map, prevPos, pos);
          markerRef.current.setRotation(deg);
        }
      }

      onProgressRef.current?.(t);
    },
    [arcCoords, returnArcCoords, roundTrip, map],
  );

  // Create / destroy MapLibre Marker
  useEffect(() => {
    if (!map || !arcCoords || arcCoords.length < 2) return;

    const el = document.createElement("div");
    markerElRef.current = el;

    const marker = new MapLibreGL.Marker({
      element: el,
      anchor: "center",
      rotationAlignment: "map",
      pitchAlignment: "map",
    })
      .setLngLat(normalizeLngLat(arcCoords[0]))
      .addTo(map);

    markerRef.current = marker;
    // Schedule state update outside the synchronous effect body to avoid
    // react-hooks/set-state-in-effect (this is a legitimate portal container).
    queueMicrotask(() => setMarkerEl(el));

    return () => {
      marker.remove();
      markerRef.current = null;
      markerElRef.current = null;
      queueMicrotask(() => setMarkerEl(null));
    };
  }, [map, arcCoords]);

  // Controlled mode
  useEffect(() => {
    if (!isControlled) return;
    updateMarker(controlledProgress);
  }, [isControlled, controlledProgress, updateMarker]);

  // Auto-play mode
  useEffect(() => {
    if (isControlled || !arcCoords || arcCoords.length < 2) return;

    startTimeRef.current = null;

    const animate = (timestamp: number) => {
      if (startTimeRef.current === null) {
        startTimeRef.current = timestamp;
      }

      const elapsed = timestamp - startTimeRef.current;
      let t = elapsed / duration;

      if (t >= 1) {
        onCompleteRef.current?.();
        if (loop) {
          // Carry over excess time for smooth loop transition instead of jumping to start
          const remainder = elapsed % duration;
          startTimeRef.current = timestamp - remainder;
          t = remainder / duration;
        } else {
          // Non-loop: finish and hide marker
          t = 1;
          updateMarker(t);
          // Hide the marker element so airplane disappears at destination
          if (markerElRef.current) {
            markerElRef.current.style.visibility = "hidden";
          }
          return;
        }
      }

      // Ensure visible (in case restarted after being hidden)
      if (markerElRef.current) {
        markerElRef.current.style.visibility = "visible";
      }

      updateMarker(t);
      animationRef.current = requestAnimationFrame(animate);
    };

    // Reset visibility when animation starts
    if (markerElRef.current) {
      markerElRef.current.style.visibility = "visible";
    }

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [isControlled, duration, loop, arcCoords, updateMarker]);

  if (!arcCoords || arcCoords.length < 2) return null;

  return (
    <>
      {markerEl &&
        createPortal(
          <div
            className={cn(
              "flex items-center justify-center text-white drop-shadow-lg",
              iconClassName,
            )}
            style={{ width: iconSize, height: iconSize }}
          >
            {icon || <DefaultAirplaneIcon size={iconSize} />}
          </div>,
          markerEl,
        )}
    </>
  );
}

/**
 * Internal component: renders a single animated airplane marker that flies
 * sequentially across multiple legs (used by FlightMultiRoute).
 *
 * Each leg's share of the total progress is proportional to its geographic
 * distance so the airplane appears to move at a constant speed.
 */
function FlightMultiLegAnimationMarker({
  waypointCoords,
  npoints,
  config,
}: {
  waypointCoords: [number, number][];
  npoints: number;
  config: FlightRouteAnimateConfig;
}) {
  const { map } = useMap();
  const markerRef = useRef<MapLibreGL.Marker | null>(null);
  const markerElRef = useRef<HTMLDivElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const [markerEl, setMarkerEl] = useState<HTMLDivElement | null>(null);

  const {
    duration = 4000,
    progress: controlledProgress,
    loop = true,
    roundTrip = false,
    icon,
    iconClassName,
    iconSize = 24,
    onProgress,
    onComplete,
  } = config;

  const isControlled = controlledProgress !== undefined;

  const onProgressRef = useRef(onProgress);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onProgressRef.current = onProgress;
    onCompleteRef.current = onComplete;
  });

  // Pre-compute all leg arc coordinates and cumulative distance breakpoints
  const legData = useMemo(() => {
    if (waypointCoords.length < 2) return null;

    const legs: { coords: [number, number][]; distance: number }[] = [];
    let totalDistance = 0;

    for (let i = 0; i < waypointCoords.length - 1; i++) {
      const from = waypointCoords[i];
      const to = waypointCoords[i + 1];
      const coords = generateArcCoordinates(from, to, npoints);
      const dist = haversineDistance(from, to);
      legs.push({ coords, distance: dist });
      totalDistance += dist;
    }

    // Build cumulative breakpoints: breakpoints[i] is the progress value
    // at which leg i starts (breakpoints[0] = 0, breakpoints[legs.length] = 1)
    const breakpoints: number[] = [0];
    let cumulative = 0;
    for (const leg of legs) {
      cumulative += leg.distance;
      breakpoints.push(totalDistance > 0 ? cumulative / totalDistance : 0);
    }
    // Ensure last breakpoint is exactly 1
    breakpoints[breakpoints.length - 1] = 1;

    return { legs, breakpoints, totalDistance };
  }, [waypointCoords, npoints]);

  // For roundTrip, pre-compute the reversed leg data
  const returnLegData = useMemo(() => {
    if (!roundTrip || !legData) return null;

    const reversedWaypoints = [...waypointCoords].reverse();
    const legs: { coords: [number, number][]; distance: number }[] = [];
    let totalDistance = 0;

    for (let i = 0; i < reversedWaypoints.length - 1; i++) {
      const from = reversedWaypoints[i];
      const to = reversedWaypoints[i + 1];
      const coords = generateArcCoordinates(from, to, npoints);
      const dist = haversineDistance(from, to);
      legs.push({ coords, distance: dist });
      totalDistance += dist;
    }

    const breakpoints: number[] = [0];
    let cumulative = 0;
    for (const leg of legs) {
      cumulative += leg.distance;
      breakpoints.push(totalDistance > 0 ? cumulative / totalDistance : 0);
    }
    breakpoints[breakpoints.length - 1] = 1;

    return { legs, breakpoints, totalDistance };
  }, [roundTrip, waypointCoords, npoints, legData]);

  // Given a progress t and leg data, compute position and bearing
  const computePositionAndBearing = useCallback(
    (
      t: number,
      data: { legs: { coords: [number, number][] }[]; breakpoints: number[] },
    ): { pos: [number, number]; bearing: number } => {
      const { legs, breakpoints } = data;

      // Find which leg we're in
      let legIndex = 0;
      for (let i = 0; i < legs.length; i++) {
        if (t <= breakpoints[i + 1]) {
          legIndex = i;
          break;
        }
        if (i === legs.length - 1) {
          legIndex = i;
        }
      }

      const legStart = breakpoints[legIndex];
      const legEnd = breakpoints[legIndex + 1];
      const legRange = legEnd - legStart;
      const legT = legRange > 0 ? (t - legStart) / legRange : 0;
      const clampedLegT = Math.max(0, Math.min(1, legT));

      const coords = legs[legIndex].coords;
      const pos = interpolatePosition(coords, clampedLegT);

      // Look ahead for bearing; fall back to looking behind at segment end
      const lookAhead = Math.min(clampedLegT + 0.01, 1);
      const nextPos = interpolatePosition(coords, lookAhead);
      let deg = 0;
      if (pos[0] !== nextPos[0] || pos[1] !== nextPos[1]) {
        deg = calculateMarkerRotation(map, pos, nextPos);
      } else {
        // At segment end, look backward to maintain correct heading
        const lookBehind = Math.max(clampedLegT - 0.01, 0);
        const prevPos = interpolatePosition(coords, lookBehind);
        if (prevPos[0] !== pos[0] || prevPos[1] !== pos[1]) {
          deg = calculateMarkerRotation(map, prevPos, pos);
        }
      }

      return { pos, bearing: deg };
    },
    [map],
  );

  // Update marker position & rotation for a given raw progress t (0-1)
  const updateMarker = useCallback(
    (t: number) => {
      if (!legData || !markerRef.current) return;

      let data: {
        legs: { coords: [number, number][] }[];
        breakpoints: number[];
      };
      let segmentT: number;

      if (roundTrip && returnLegData) {
        if (t <= 0.5) {
          data = legData;
          segmentT = t * 2;
        } else {
          data = returnLegData;
          segmentT = (t - 0.5) * 2;
        }
      } else {
        data = legData;
        segmentT = t;
      }

      const { pos, bearing: deg } = computePositionAndBearing(segmentT, data);
      markerRef.current.setLngLat(normalizeLngLat(pos));
      markerRef.current.setRotation(deg);

      onProgressRef.current?.(t);
    },
    [legData, returnLegData, roundTrip, computePositionAndBearing],
  );

  // Create / destroy MapLibre Marker
  useEffect(() => {
    if (!map || !legData) return;

    const el = document.createElement("div");
    markerElRef.current = el;

    const firstCoord = legData.legs[0]?.coords[0];
    if (!firstCoord) return;

    const marker = new MapLibreGL.Marker({
      element: el,
      anchor: "center",
      rotationAlignment: "map",
      pitchAlignment: "map",
    })
      .setLngLat(normalizeLngLat(firstCoord))
      .addTo(map);

    markerRef.current = marker;
    // Schedule state update outside the synchronous effect body to avoid
    // react-hooks/set-state-in-effect (this is a legitimate portal container).
    queueMicrotask(() => setMarkerEl(el));

    return () => {
      marker.remove();
      markerRef.current = null;
      markerElRef.current = null;
      queueMicrotask(() => setMarkerEl(null));
    };
  }, [map, legData]);

  // Controlled mode
  useEffect(() => {
    if (!isControlled) return;
    updateMarker(controlledProgress);
  }, [isControlled, controlledProgress, updateMarker]);

  // Auto-play mode
  useEffect(() => {
    if (isControlled || !legData) return;

    startTimeRef.current = null;

    const animate = (timestamp: number) => {
      if (startTimeRef.current === null) {
        startTimeRef.current = timestamp;
      }

      const elapsed = timestamp - startTimeRef.current;
      let t = elapsed / duration;

      if (t >= 1) {
        onCompleteRef.current?.();
        if (loop) {
          // Carry over excess time for smooth loop transition instead of jumping to start
          const remainder = elapsed % duration;
          startTimeRef.current = timestamp - remainder;
          t = remainder / duration;
        } else {
          t = 1;
          updateMarker(t);
          if (markerElRef.current) {
            markerElRef.current.style.visibility = "hidden";
          }
          return;
        }
      }

      if (markerElRef.current) {
        markerElRef.current.style.visibility = "visible";
      }

      updateMarker(t);
      animationRef.current = requestAnimationFrame(animate);
    };

    if (markerElRef.current) {
      markerElRef.current.style.visibility = "visible";
    }

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [isControlled, duration, loop, legData, updateMarker]);

  if (!legData) return null;

  return (
    <>
      {markerEl &&
        createPortal(
          <div
            className={cn(
              "flex items-center justify-center text-white drop-shadow-lg",
              iconClassName,
            )}
            style={{ width: iconSize, height: iconSize }}
          >
            {icon || <DefaultAirplaneIcon size={iconSize} />}
          </div>,
          markerEl,
        )}
    </>
  );
}

/**
 * Clamps the map's minimum zoom so a single world spans the viewport width,
 * preventing repeated world copies when zooming out on a map rendered with
 * `renderWorldCopies`. Render inside <Map>; set `enabled` to false to lift
 * the clamp (e.g. while a globe projection is active).
 */
function SingleWorldZoomLimit({ enabled = true }: { enabled?: boolean }) {
  const { map, isLoaded } = useMap();
  useEffect(() => {
    if (!map || !isLoaded) return;
    if (!enabled) {
      map.setMinZoom(0);
      return;
    }
    const updateMinZoom = () => {
      const width = map.getContainer().clientWidth;
      if (width <= 0) return;
      // MapLibre zoom is defined against a 512px world at zoom 0.
      map.setMinZoom(Math.max(Math.log2(width / 512), 0));
    };
    updateMinZoom();
    map.on("resize", updateMinZoom);
    return () => {
      map.off("resize", updateMinZoom);
      map.setMinZoom(0);
    };
  }, [map, isLoaded, enabled]);
  return null;
}

export {
  FlightAirport,
  FlightRoute,
  FlightRoutes,
  FlightMultiRoute,
  SingleWorldZoomLimit,
  airports,
  resolveAirport,
  getAirportInfo,
  generateArcGeometry,
  generateArcCoordinates,
  getRouteSunEvents,
};
export type {
  FlightRouteAnimateConfig,
  FlightRouteSunEventsConfig,
  FlightRouteWindsAloftConfig,
  FlightRouteProps,
  FlightAirportProps,
  FlightRouteData,
  FlightRoutesProps,
  FlightMultiRouteProps,
};

export {
  FlightTracker,
  FlightRouteLabel,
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
  NIGHT_LIGHTS_TILES,
} from "./flight-visualizations";
export type {
  FlightTrackerProps,
  FlightRouteLabelAnimateConfig,
  FlightRouteLabelMode,
  FlightRouteLabelPosition,
  FlightRouteLabelSize,
  FlightRouteLabelProps,
  FlightNetworkRoute,
  FlightNetworkProps,
  FlightRangeBand,
  FlightRangeProps,
  EtopsLayerProps,
  EtopsRouteAnalysisOptions,
  AirspaceAvoidanceLayerProps,
  AirspaceAvoidanceAnalysisOptions,
  AircraftTrailAltitudeColorStop,
  AircraftTrailPosition,
  AircraftTrailProps,
  FlightFlowRoute,
  FlightFlowProps,
  DayNightTerminatorProps,
  JetStreamLayerProps,
  JetStreamColorStop,
  NightLightsLayerProps,
} from "./flight-visualizations";
export {
  compareRouteWinds,
  fetchWindsAloft,
  fetchWindField,
  sampleWindField,
  sampleGreatCircle,
  summarizeRouteWind,
  windComponents,
  windVector,
  DEFAULT_CRUISE_TAS_KNOTS,
} from "./flight-wind";
export type {
  WindField,
  WindFieldBounds,
  WindPressureLevel,
  WindSample,
  RouteWindSample,
  RouteWindSummary,
  RouteWindComparison,
  FetchWindsAloftOptions,
  FetchWindFieldOptions,
  CompareRouteWindsOptions,
} from "./flight-wind";
export {
  getSubsolarPoint,
  getSunElevation,
  getSunAzimuth,
  getTerminatorLine,
  getFlightSunEvents,
  SUN_HORIZON_DEGREES,
} from "./flight-sun";
export type {
  SubsolarPoint,
  SunEvent,
  SunEventType,
  SunTime,
  FlightSunEventsOptions,
} from "./flight-sun";
export {
  WindowViewGuide,
  WindowViewTimeline,
  getRouteWindowView,
  windowViewEventTitle,
} from "./flight-window-view-guide";
export type {
  WindowViewGuideProps,
  WindowViewTimelineProps,
  RouteWindowViewOptions,
} from "./flight-window-view-guide";
export {
  getWindowViewGuide,
  getGeomagneticLatitude,
  formatWindowViewTime,
  WINDOW_VIEW_LANDMARKS,
  GEOMAGNETIC_NORTH_POLE,
} from "./flight-window-view";
export type {
  WindowSide,
  WindowViewSide,
  WindowViewLandmark,
  WindowViewLandmarkKind,
  WindowViewEvent,
  WindowViewSunEvent,
  WindowViewLandmarkEvent,
  WindowViewAuroraEvent,
  WindowViewSideSummary,
  WindowViewGuideResult,
  WindowViewGuideOptions,
} from "./flight-window-view";
export {
  ETOPS_LEVELS,
  ETOPS_DEFAULT_SPEED_KNOTS,
  ETOPS_ALTERNATES,
  getEtopsRadiusKm,
  getDiversionMinutes,
  greatCircleDistanceKm,
  // flight-wind also exports a sampleGreatCircle (leg midpoints with course),
  // so this one, which includes the endpoints, gets its own public name.
  sampleGreatCircle as sampleEtopsGreatCircle,
  analyzeEtopsPath,
  getEtopsSampleAt,
  getEtopsAlternateKey,
  getEtopsLimitCrossing,
} from "./flight-etops";
export type {
  EtopsAlternateInput,
  EtopsAlternate,
  EtopsRouteSample,
  EtopsExceedance,
  EtopsRouteAnalysis,
  EtopsRouteOptions,
} from "./flight-etops";
export {
  AIRSPACE_ZONES,
  AIRSPACE_DEFAULT_CRUISE_KNOTS,
  AIRSPACE_DEFAULT_FUEL_BURN_KG_PER_HOUR,
  AIRSPACE_DEFAULT_MARGIN_KM,
  findAirspaceAvoidanceRoute,
  resolveAirspaceZones,
  getAirspaceZoneRings,
  getAirspaceZoneLabelPoint,
  isInsideAirspaceZone,
  formatAirspaceMinutes,
} from "./flight-airspace";
export type {
  AirspaceGeometry,
  AirspaceZone,
  AirspaceZoneId,
  AirspaceZoneInput,
  AirspaceAvoidanceOptions,
  AirspaceAvoidanceAnalysis,
} from "./flight-airspace";

export {
  FlightChaseCamera,
  getGreatCircleChaseTarget,
  FLIGHT_CHASE_CAMERA_MODES,
  FLIGHT_CHASE_CAMERA_SHOTS,
} from "./flight-chase-camera";
export type {
  FlightChaseCameraProps,
  FlightChaseCameraMode,
  FlightChaseCameraShot,
  FlightChaseCameraTarget,
} from "./flight-chase-camera";

export {
  FlightTimeZoneStrip,
  FlightTimeZoneCrossings,
} from "./flight-time-zone-strip";
export type {
  FlightTimeZoneStripProps,
  FlightTimeZoneCrossingsProps,
} from "./flight-time-zone-strip";
export {
  getFlightTimeline,
  getRouteTimeZoneCrossings,
  getAirportTimeZone,
  describeTimeDifference,
  INTERNATIONAL_DATE_LINE,
} from "./flight-time-zones";
export type {
  FlightTimeline,
  FlightTimelineOptions,
  FlightLocalTime,
  FlightTimeInput,
  TimeZoneCrossing,
  JetLagTip,
} from "./flight-time-zones";
export {
  FlightAltitudeProfile,
  FlightAltitudeProfileMarkers,
} from "./flight-altitude-profile-strip";
export type {
  FlightAltitudeProfileProps,
  FlightAltitudeProfileMarkersProps,
  AltitudeUnit,
} from "./flight-altitude-profile-strip";
export {
  getFlightAltitudeProfile,
  getAltitudeProfileAt,
  fetchTerrainElevation,
  fetchRouteTerrain,
  DEFAULT_CRUISE_ALTITUDE_FT,
  DEFAULT_CLIMB_NM_PER_1000_FT,
  DEFAULT_DESCENT_NM_PER_1000_FT,
} from "./flight-altitude-profile";
export type {
  AltitudeProfilePhase,
  AltitudeProfileSample,
  AltitudeProfilePoint,
  AltitudeProfileReading,
  FlightAltitudeProfileOptions,
  FlightAltitudeProfileResult,
  FetchTerrainElevationOptions,
} from "./flight-altitude-profile";
