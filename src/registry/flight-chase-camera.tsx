"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type * as MapLibreGL from "maplibre-gl";

import { useMap } from "@/components/ui/map";
import { cn } from "@/lib/utils";

import type { AirportRef } from "./flight-airports";
import { resolveAirport } from "./flight-airports-utils";

/**
 * FlightChaseCamera: a camera controller for `<Map>` that follows an
 * aircraft. It does not draw anything on the map itself — pair it with
 * FlightRoute's animation, FlightTracker or AircraftTrail and feed it the
 * same progress or position. Dragging, rotating or tilting the map hands
 * control back to the user; the lock button (or `locked`) takes it again.
 */

type Coordinates = [number, number];

export type FlightChaseCameraMode = "chase" | "orbit" | "forward";

/** How the camera frames the aircraft in one mode. */
export type FlightChaseCameraShot = {
  /** Map zoom while following. */
  zoom: number;
  /** Camera tilt in degrees (0 looks straight down). */
  pitch: number;
  /**
   * Where the aircraft sits on screen, as a fraction of the map's height
   * below the centre. 0 keeps it centred; 0.2 leaves more sky ahead.
   */
  offset: number;
};

export const FLIGHT_CHASE_CAMERA_SHOTS: Record<
  FlightChaseCameraMode,
  FlightChaseCameraShot
> = {
  // Behind the tail, looking along the heading.
  chase: { zoom: 5.4, pitch: 60, offset: 0.18 },
  // Circling the aircraft, centred.
  orbit: { zoom: 5, pitch: 52, offset: 0 },
  // Low and close, looking out to the horizon ahead.
  forward: { zoom: 6.6, pitch: 76, offset: 0.26 },
};

export const FLIGHT_CHASE_CAMERA_MODES: readonly FlightChaseCameraMode[] = [
  "chase",
  "orbit",
  "forward",
];

const MODE_LABELS: Record<FlightChaseCameraMode, string> = {
  chase: "Chase",
  orbit: "Orbit",
  forward: "Forward",
};

export type FlightChaseCameraTarget = {
  /** Aircraft position, [longitude, latitude]. */
  position: Coordinates;
  /** Course over the ground in degrees clockwise from north. */
  heading: number;
};

const DEG = Math.PI / 180;

function normalizeLongitude(longitude: number) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

function normalizeDegrees(value: number) {
  return ((value % 360) + 360) % 360;
}

/** Signed difference b − a in degrees, in (−180, 180]. */
function angleDelta(a: number, b: number) {
  let delta = normalizeDegrees(b - a);
  if (delta > 180) delta -= 360;
  return delta;
}

function clamp01(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Initial great-circle course from a to b, degrees clockwise from north. */
function initialBearing(a: Coordinates, b: Coordinates) {
  const lat1 = a[1] * DEG;
  const lat2 = b[1] * DEG;
  const dLon = (b[0] - a[0]) * DEG;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return normalizeDegrees(Math.atan2(y, x) / DEG);
}

/**
 * Position and heading at `progress` (0–1) along the great circle from
 * `from` to `to`. Distance along the arc is linear in progress, the same
 * constant-speed parameterisation FlightRoute's animation and FlightTracker
 * use, so the camera stays on the aircraft they draw.
 */
export function getGreatCircleChaseTarget(
  from: Coordinates,
  to: Coordinates,
  progress: number,
): FlightChaseCameraTarget {
  const t = clamp01(progress);
  const lon1 = from[0] * DEG;
  const lat1 = from[1] * DEG;
  const lon2 = to[0] * DEG;
  const lat2 = to[1] * DEG;
  const a = [
    Math.cos(lat1) * Math.cos(lon1),
    Math.cos(lat1) * Math.sin(lon1),
    Math.sin(lat1),
  ];
  const b = [
    Math.cos(lat2) * Math.cos(lon2),
    Math.cos(lat2) * Math.sin(lon2),
    Math.sin(lat2),
  ];
  const dot = Math.min(
    1,
    Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]),
  );
  const omega = Math.acos(dot);

  if (omega < 1e-9) {
    return { position: [normalizeLongitude(from[0]), from[1]], heading: 0 };
  }

  const pointAt = (fraction: number): Coordinates => {
    const s = Math.sin(omega);
    const wa = Math.sin((1 - fraction) * omega) / s;
    const wb = Math.sin(fraction * omega) / s;
    const x = wa * a[0] + wb * b[0];
    const y = wa * a[1] + wb * b[1];
    const z = wa * a[2] + wb * b[2];
    return [
      Math.atan2(y, x) / DEG,
      Math.atan2(z, Math.sqrt(x * x + y * y)) / DEG,
    ];
  };

  const position = pointAt(t);
  // Course at the point: towards a point just ahead, or away from one just
  // behind at the very end of the route.
  const step = 0.002;
  const heading =
    t + step <= 1
      ? initialBearing(position, pointAt(t + step))
      : normalizeDegrees(initialBearing(position, pointAt(t - step)) + 180);

  return { position, heading };
}

const EARTH_RADIUS_M = 6_371_008.8;
const EARTH_CIRCUMFERENCE_M = 2 * Math.PI * EARTH_RADIUS_M;

/** The point `distance` metres from `origin` along `course` degrees. */
function destinationPoint(
  origin: Coordinates,
  course: number,
  distance: number,
): Coordinates {
  const delta = distance / EARTH_RADIUS_M;
  const theta = course * DEG;
  const lat1 = origin[1] * DEG;
  const lon1 = origin[0] * DEG;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(delta) +
      Math.cos(lat1) * Math.sin(delta) * Math.cos(theta),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(lat1),
      Math.cos(delta) - Math.sin(lat1) * Math.sin(lat2),
    );
  return [normalizeLongitude(lon2 / DEG), lat2 / DEG];
}

/**
 * Ground distance (metres, along the view direction) between the map centre
 * and a point that appears `screenOffset` pixels below it, for a pinhole
 * camera tilted `pitch` degrees. Perspective makes this non-linear: at a
 * steep tilt a few pixels near the horizon cover a long way.
 */
function groundDistanceForScreenOffset(
  screenOffset: number,
  height: number,
  pitch: number,
  zoom: number,
  latitude: number,
  verticalFov: number,
) {
  const focal = height / 2 / Math.tan((verticalFov * DEG) / 2);
  const tilt = pitch * DEG;
  const depression = Math.PI / 2 - tilt + Math.atan(screenOffset / focal);
  if (depression <= 0) return 0;
  const pixels =
    focal * (Math.sin(tilt) - Math.cos(tilt) / Math.tan(depression));
  const metresPerPixel =
    (EARTH_CIRCUMFERENCE_M * Math.cos(latitude * DEG)) / (512 * 2 ** zoom);
  return pixels * metresPerPixel;
}

/**
 * Moves the map centre so `point` appears `offset` × height below the
 * middle of the map, keeping zoom, bearing and pitch: the centre goes
 * ahead of the point along the camera's bearing by the ground distance
 * that offset covers in perspective, then one measured correction absorbs
 * the globe's curvature.
 */
function readView(map: ChaseMap): CameraState {
  const center = map.getCenter();
  return {
    center: [center.lng, center.lat],
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
  };
}

function viewMatches(map: ChaseMap, view: CameraState) {
  const now = readView(map);
  return (
    Math.abs(angleDelta(view.center[0], now.center[0])) < 1e-7 &&
    Math.abs(view.center[1] - now.center[1]) < 1e-7 &&
    Math.abs(view.zoom - now.zoom) < 1e-5 &&
    Math.abs(angleDelta(view.bearing, now.bearing)) < 1e-4 &&
    Math.abs(view.pitch - now.pitch) < 1e-4
  );
}

function placeOnScreen(map: ChaseMap, point: Coordinates, offset: number) {
  const height = map.getCanvas().clientHeight;
  if (height <= 0) return;
  const goalY = height / 2 + offset * height;
  const fov =
    typeof map.getVerticalFieldOfView === "function"
      ? map.getVerticalFieldOfView()
      : 36.87;
  const pitch = map.getPitch();
  const zoom = map.getZoom();
  const bearing = map.getBearing();

  let screenOffset = offset * height;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const distance = groundDistanceForScreenOffset(
      screenOffset,
      height,
      pitch,
      zoom,
      point[1],
      fov,
    );
    if (!Number.isFinite(distance)) return;
    map.jumpTo({ center: destinationPoint(point, bearing, distance) });
    let measured: number;
    try {
      measured = map.project(point).y;
    } catch {
      return;
    }
    const error = goalY - measured;
    if (!Number.isFinite(error) || Math.abs(error) < 0.5) return;
    screenOffset += error;
  }
}

type ChaseMap = NonNullable<ReturnType<typeof useMap>["map"]>;
type TileZoomFunction = NonNullable<MapLibreGL.Source["calculateTileZoom"]>;

/** MapLibre's default tile level-of-detail parameters. */
const DEFAULT_MAX_ZOOM_LEVELS_ON_SCREEN = 9.314;
const DEFAULT_TILE_COUNT_MAX_MIN_RATIO = 3;

/**
 * Works around a MapLibre globe bug that freezes the page when a tilted
 * camera follows a flight across the antimeridian (TPE → SFO, SYD → SCL).
 *
 * When the map centre and the point under the camera sit on opposite sides
 * of ±180°, MapLibre measures the camera-to-centre distance the long way
 * round the world (about 1 world instead of a few hundredths). The tile
 * level of detail scales with that distance, so every visible tile asks
 * for ~5 more zoom levels and thousands of tiles load at once.
 *
 * Every source gets a tile-zoom function that replaces an impossible
 * camera-to-centre distance with the real one (straight down to the ground
 * is `distanceToTileZ`; along the tilted view ray it is that over
 * cos(pitch)) and otherwise defers to MapLibre's own function.
 */
function useAntimeridianTileFix(map: ChaseMap | null) {
  useEffect(() => {
    if (!map || typeof map.setSourceTileLodParams !== "function") return;
    const patched = new Map<
      string,
      { source: MapLibreGL.Source; original: TileZoomFunction | undefined }
    >();

    const patchSource = (id: string) => {
      const source = map.getSource(id);
      if (!source || patched.get(id)?.source === source) return;
      const original = source.calculateTileZoom;
      if (!original) {
        // Materialise MapLibre's default so there is something to wrap.
        map.setSourceTileLodParams(
          DEFAULT_MAX_ZOOM_LEVELS_ON_SCREEN,
          DEFAULT_TILE_COUNT_MAX_MIN_RATIO,
          id,
        );
      }
      const base = source.calculateTileZoom;
      if (!base) return;
      source.calculateTileZoom = (
        requestedCenterZoom,
        distanceToTile2D,
        distanceToTileZ,
        distanceToCenter3D,
        cameraVerticalFOV,
      ) => {
        const expected =
          distanceToTileZ / Math.max(Math.cos(map.getPitch() * DEG), 1e-3);
        return base(
          requestedCenterZoom,
          distanceToTile2D,
          distanceToTileZ,
          distanceToCenter3D > expected * 2 ? expected : distanceToCenter3D,
          cameraVerticalFOV,
        );
      };
      patched.set(id, { source, original });
    };

    const patchAll = () => {
      const style = map.getStyle();
      if (!style) return;
      for (const id of Object.keys(style.sources)) patchSource(id);
    };
    const onSourceData = (event: MapLibreGL.MapSourceDataEvent) => {
      if (event.sourceId && !patched.has(event.sourceId)) {
        patchSource(event.sourceId);
      }
    };

    if (map.isStyleLoaded()) patchAll();
    map.on("styledata", patchAll);
    map.on("sourcedata", onSourceData);
    return () => {
      map.off("styledata", patchAll);
      map.off("sourcedata", onSourceData);
      for (const { source, original } of patched.values()) {
        source.calculateTileZoom = original;
      }
    };
  }, [map]);
}

/**
 * Below this zoom MapLibre's globe covers the screen with one tile zoom
 * level (it switches to distance-based detail above zoom 5), so the
 * antimeridian bug below can't inflate the background layer, which no
 * source-level fix reaches.
 */
const SEAM_SAFE_ZOOM = 4.98;

/**
 * Whether the antimeridian lies between the point under the camera and the
 * map centre, with a margin either side. The camera-to-centre distance is
 * measured as it will be at SEAM_SAFE_ZOOM (it grows as the camera zooms
 * out), and the margin is that distance again, so the camera has eased out
 * of the affected zooms before the seam gets between the two.
 */
function viewNearsAntimeridian(map: ChaseMap) {
  const pitch = map.getPitch();
  if (pitch < 1) return false;
  const canvas = map.getCanvas();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width <= 0 || height <= 0) return false;
  const fov =
    typeof map.getVerticalFieldOfView === "function"
      ? map.getVerticalFieldOfView()
      : 36.87;
  const cameraToCenter = height / 2 / Math.tan((fov * DEG) / 2);
  let below: { lng: number };
  try {
    // The same screen point MapLibre uses for the camera's ground position.
    below = map.unproject([
      width / 2,
      height / 2 + Math.tan(pitch * DEG) * cameraToCenter,
    ]);
  } catch {
    return false;
  }
  if (!Number.isFinite(below.lng)) return false;
  const centerLng = map.getCenter().lng;
  const span =
    angleDelta(below.lng, centerLng) *
    Math.max(1, 2 ** (map.getZoom() - SEAM_SAFE_ZOOM));
  const start = centerLng - span * 2;
  const end = centerLng + span;
  return (
    Math.floor((Math.min(start, end) + 180) / 360) !==
    Math.floor((Math.max(start, end) + 180) / 360)
  );
}

type CameraState = {
  /** The point the camera looks at (the aircraft, smoothed). */
  center: Coordinates;
  zoom: number;
  bearing: number;
  pitch: number;
};

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** A prop that can be controlled or left to internal state. */
function useControllableState<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void,
) {
  const [internal, setInternal] = useState(defaultValue);
  const isControlled = value !== undefined;
  const current = isControlled ? value : internal;
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const set = useCallback(
    (next: T) => {
      if (!isControlled) setInternal(next);
      onChangeRef.current?.(next);
    },
    [isControlled],
  );
  return [current, set] as const;
}

export type FlightChaseCameraProps = {
  /** Departure airport; with `to` and `progress`, the camera follows the great circle. */
  from?: AirportRef;
  /** Arrival airport. */
  to?: AirportRef;
  /** Flight progress from 0 to 1 along `from` → `to`. */
  progress?: number;
  /**
   * Explicit aircraft position, [longitude, latitude], for live feeds or a
   * recorded trail. Takes precedence over `from`/`to`/`progress`.
   */
  position?: Coordinates;
  /**
   * Aircraft heading in degrees clockwise from north. With `position` and no
   * heading, the camera uses the course from the previous position.
   */
  heading?: number;
  /** Camera mode (controlled). */
  mode?: FlightChaseCameraMode;
  /** Initial mode when uncontrolled (default "chase"). */
  defaultMode?: FlightChaseCameraMode;
  onModeChange?: (mode: FlightChaseCameraMode) => void;
  /** Whether the camera follows the aircraft (controlled). */
  locked?: boolean;
  /** Initial lock when uncontrolled (default true). */
  defaultLocked?: boolean;
  /** Called with false when the user drags, rotates or tilts the map, and with true on re-lock. */
  onLockedChange?: (locked: boolean) => void;
  /** Override the mode's zoom. Wheel and pinch zoom while locked adjust it. */
  zoom?: number;
  /** Override the mode's pitch, in degrees. */
  pitch?: number;
  /** Override where the aircraft sits on screen (fraction of height below centre). */
  offset?: number;
  /** Orbit speed in degrees per second (default 12). Stopped when the user prefers reduced motion. */
  orbitSpeed?: number;
  /**
   * Seconds the camera takes to settle on a new target (time constant of
   * the exponential smoothing, default 0.45). 0 snaps every frame.
   */
  smoothing?: number;
  /** Show the mode switch and re-lock button over the map (default true). */
  showControls?: boolean;
  /** Corner for the controls (default "top-right"). */
  controlsPosition?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  /** Additional CSS classes for the controls. */
  className?: string;
  /** Extra content rendered inside the controls bar, after the buttons. */
  children?: ReactNode;
};

const CONTROLS_POSITION_CLASSES = {
  "top-left": "top-2 left-2",
  "top-right": "top-2 right-2",
  "bottom-left": "bottom-2 left-2",
  "bottom-right": "bottom-8 right-2",
} as const;

/** Steepest tilt a shot may ask for (MapLibre's usual ceiling). */
const MAX_PITCH = 85;

function FlightChaseCamera({
  from,
  to,
  progress = 0,
  position,
  heading,
  mode: modeProp,
  defaultMode = "chase",
  onModeChange,
  locked: lockedProp,
  defaultLocked = true,
  onLockedChange,
  zoom,
  pitch,
  offset,
  orbitSpeed = 12,
  smoothing = 0.45,
  showControls = true,
  controlsPosition = "top-right",
  className,
  children,
}: FlightChaseCameraProps) {
  const { map, isLoaded } = useMap();
  const reducedMotion = usePrefersReducedMotion();
  useAntimeridianTileFix(map);
  const [mode, setMode] = useControllableState(
    modeProp,
    defaultMode,
    onModeChange,
  );
  const [locked, setLocked] = useControllableState(
    lockedProp,
    defaultLocked,
    onLockedChange,
  );

  // ---- Target -----------------------------------------------------------
  const fromKey = from === undefined ? "" : JSON.stringify(from);
  const toKey = to === undefined ? "" : JSON.stringify(to);
  const endpoints = useMemo(() => {
    if (!fromKey || !toKey) return null;
    try {
      return {
        from: resolveAirport(JSON.parse(fromKey) as AirportRef),
        to: resolveAirport(JSON.parse(toKey) as AirportRef),
      };
    } catch (error) {
      console.warn(error);
      return null;
    }
  }, [fromKey, toKey]);

  const previousPositionRef = useRef<{
    position: Coordinates;
    heading: number;
  } | null>(null);
  const positionLng = position?.[0];
  const positionLat = position?.[1];

  const target = useMemo<FlightChaseCameraTarget | null>(() => {
    if (positionLng !== undefined && positionLat !== undefined) {
      return {
        position: [normalizeLongitude(positionLng), positionLat],
        heading: heading ?? 0,
      };
    }
    if (endpoints) {
      return getGreatCircleChaseTarget(endpoints.from, endpoints.to, progress);
    }
    return null;
  }, [positionLng, positionLat, heading, endpoints, progress]);

  // Heading for a bare position: the course from the last distinct position.
  const targetRef = useRef<FlightChaseCameraTarget | null>(null);
  useEffect(() => {
    if (!target) {
      targetRef.current = null;
      return;
    }
    if (positionLng !== undefined && heading === undefined) {
      const previous = previousPositionRef.current;
      let derived = previous?.heading ?? 0;
      if (
        previous &&
        (previous.position[0] !== target.position[0] ||
          previous.position[1] !== target.position[1])
      ) {
        derived = initialBearing(previous.position, target.position);
      }
      previousPositionRef.current = {
        position: target.position,
        heading: derived,
      };
      targetRef.current = { position: target.position, heading: derived };
      return;
    }
    previousPositionRef.current = {
      position: target.position,
      heading: target.heading,
    };
    targetRef.current = target;
  }, [target, positionLng, heading]);

  // ---- Shot ---------------------------------------------------------------
  const base =
    FLIGHT_CHASE_CAMERA_SHOTS[mode] ?? FLIGHT_CHASE_CAMERA_SHOTS.chase;
  const shot = useMemo<FlightChaseCameraShot>(
    () => ({
      zoom: zoom ?? base.zoom,
      pitch: Math.min(MAX_PITCH, Math.max(0, pitch ?? base.pitch)),
      offset: Math.min(0.4, Math.max(-0.4, offset ?? base.offset)),
    }),
    [zoom, pitch, offset, base],
  );
  const shotRef = useRef(shot);
  const orbitSpeedRef = useRef(orbitSpeed);
  const smoothingRef = useRef(smoothing);
  const modeRef = useRef(mode);
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    shotRef.current = shot;
    orbitSpeedRef.current = orbitSpeed;
    smoothingRef.current = smoothing;
    modeRef.current = mode;
    reducedMotionRef.current = reducedMotion;
  });

  /** Zoom the user added with the wheel or a pinch while locked. */
  const zoomAdjustRef = useRef(0);
  /** Orbit angle around the aircraft, relative to its heading. */
  const orbitAngleRef = useRef(0);
  useEffect(() => {
    zoomAdjustRef.current = 0;
  }, [mode, shot.zoom]);

  // ---- Hand control back on drag, rotate or tilt ---------------------------
  const setLockedRef = useRef(setLocked);
  useEffect(() => {
    setLockedRef.current = setLocked;
  });
  useEffect(() => {
    if (!map || !locked) return;
    const release = (event: { originalEvent?: unknown }) => {
      // Only gestures carry an originalEvent; the camera's own jumps don't.
      if (event.originalEvent) setLockedRef.current(false);
    };
    map.on("dragstart", release);
    map.on("rotatestart", release);
    map.on("pitchstart", release);
    return () => {
      map.off("dragstart", release);
      map.off("rotatestart", release);
      map.off("pitchstart", release);
    };
  }, [map, locked]);

  // Every camera call resets MapLibre's gesture handlers, so the follow loop
  // holds still while a pointer is down on the map: otherwise a drag could
  // never get far enough to start.
  const pointerDownRef = useRef(false);
  useEffect(() => {
    if (!map) return;
    const down = () => {
      pointerDownRef.current = true;
    };
    const up = () => {
      pointerDownRef.current = false;
    };
    map.on("mousedown", down);
    map.on("touchstart", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      map.off("mousedown", down);
      map.off("touchstart", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
      pointerDownRef.current = false;
    };
  }, [map]);

  // ---- Allow the steep forward pitch ---------------------------------------
  // Raised only as far as a shot needs and kept while mounted, so switching
  // modes or taking over never snaps the tilt; the old limit comes back on
  // unmount.
  const originalMaxPitchRef = useRef<number | null>(null);
  useEffect(() => {
    if (!map) return;
    if (originalMaxPitchRef.current === null) {
      originalMaxPitchRef.current = map.getMaxPitch();
    }
    if (map.getMaxPitch() < shot.pitch) map.setMaxPitch(shot.pitch);
  }, [map, shot.pitch]);
  useEffect(() => {
    if (!map) return;
    return () => {
      const original = originalMaxPitchRef.current;
      originalMaxPitchRef.current = null;
      if (original === null) return;
      try {
        if (map.getPitch() > original) map.setPitch(original);
        map.setMaxPitch(original);
      } catch {
        // The map may already be removed.
      }
    };
  }, [map]);

  // ---- Follow loop -----------------------------------------------------------
  useEffect(() => {
    if (!map || !isLoaded || !locked) return;

    // Re-locking starts from the mode's own framing.
    zoomAdjustRef.current = 0;
    const startCenter = map.getCenter();
    const camera: CameraState = {
      center: [startCenter.lng, startCenter.lat],
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
    };
    // The look-at point is the aircraft, not the map centre: start it at
    // whatever is at the aircraft's screen offset now, so re-locking glides.
    let initialised = false;
    let lastZoom: number | null = null;
    let lastTime: number | null = null;
    let applied:
      | (CameraState & {
          offset: number;
          width: number;
          height: number;
          // The map's real view after the offset correction, to notice a
          // host moving the camera (e.g. a controlled viewport).
          view: CameraState;
        })
      | null = null;
    let frame = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const goal = targetRef.current;
      if (!goal) return;

      const dt = lastTime === null ? 0 : Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // A gesture (or a wheel or button zoom easing in) is under way: let it
      // run. A zoom is picked up below once it ends; a drag unlocks.
      if (pointerDownRef.current || map.isMoving()) return;

      // Someone zoomed (wheel, pinch, zoom buttons): keep it as an adjustment.
      const mapZoom = map.getZoom();
      if (lastZoom !== null && Math.abs(mapZoom - lastZoom) > 1e-6) {
        zoomAdjustRef.current += mapZoom - lastZoom;
        camera.zoom = mapZoom;
      }

      const currentShot = shotRef.current;
      if (modeRef.current === "orbit" && !reducedMotionRef.current) {
        orbitAngleRef.current = normalizeDegrees(
          orbitAngleRef.current + orbitSpeedRef.current * dt,
        );
      }
      const goalBearing =
        modeRef.current === "orbit"
          ? goal.heading + orbitAngleRef.current
          : goal.heading;
      let seamClamp = false;
      let goalZoom = Math.min(
        map.getMaxZoom(),
        Math.max(map.getMinZoom(), currentShot.zoom + zoomAdjustRef.current),
      );
      // Near the antimeridian, stay below the zoom where MapLibre's globe
      // starts varying tile detail with distance (see useAntimeridianTileFix).
      if (goalZoom > SEAM_SAFE_ZOOM && viewNearsAntimeridian(map)) {
        goalZoom = Math.max(map.getMinZoom(), SEAM_SAFE_ZOOM);
        seamClamp = true;
      }

      if (!initialised) {
        initialised = true;
        if (smoothingRef.current <= 0) {
          camera.center = [...goal.position];
        } else {
          // Start from what sits at the aircraft's screen offset now (not
          // the map centre, which already includes the offset), so re-locking
          // a settled shot does not jump; the camera glides over from there.
          const canvas = map.getCanvas();
          let lookAt: Coordinates = [startCenter.lng, startCenter.lat];
          if (currentShot.offset !== 0 && canvas.clientHeight > 0) {
            try {
              const point = map.unproject([
                canvas.clientWidth / 2,
                canvas.clientHeight / 2 +
                  currentShot.offset * canvas.clientHeight,
              ]);
              if (Number.isFinite(point.lng) && Number.isFinite(point.lat)) {
                lookAt = [point.lng, point.lat];
              }
            } catch {
              // Off the globe: fall back to the map centre.
            }
          }
          camera.center = lookAt;
        }
      }

      const tau = smoothingRef.current;
      const k = tau <= 0 ? 1 : 1 - Math.exp(-dt / tau);

      // Unwrap so the camera takes the short way across the antimeridian.
      const goalLng =
        camera.center[0] + angleDelta(camera.center[0], goal.position[0]);
      camera.center = [
        normalizeLongitude(camera.center[0] + (goalLng - camera.center[0]) * k),
        camera.center[1] + (goal.position[1] - camera.center[1]) * k,
      ];
      // Zoom out of the seam's danger zone three times faster than usual.
      const zoomK =
        seamClamp && goalZoom < camera.zoom && tau > 0
          ? 1 - Math.exp(-dt / (tau / 3))
          : k;
      camera.zoom += (goalZoom - camera.zoom) * zoomK;
      camera.pitch += (currentShot.pitch - camera.pitch) * k;
      camera.bearing = normalizeDegrees(
        camera.bearing + angleDelta(camera.bearing, goalBearing) * k,
      );

      // Settled (paused, nothing left to ease, same map size): leave the
      // map alone so it stops repainting. A resize re-frames the offset.
      const canvas = map.getCanvas();
      if (
        applied &&
        Math.abs(angleDelta(applied.center[0], camera.center[0])) < 1e-7 &&
        Math.abs(applied.center[1] - camera.center[1]) < 1e-7 &&
        Math.abs(applied.zoom - camera.zoom) < 1e-5 &&
        Math.abs(angleDelta(applied.bearing, camera.bearing)) < 1e-4 &&
        Math.abs(applied.pitch - camera.pitch) < 1e-4 &&
        applied.offset === currentShot.offset &&
        applied.width === canvas.clientWidth &&
        applied.height === canvas.clientHeight &&
        viewMatches(map, applied.view)
      ) {
        lastZoom = map.getZoom();
        return;
      }
      map.jumpTo({
        center: camera.center,
        zoom: camera.zoom,
        bearing: camera.bearing,
        pitch: camera.pitch,
      });

      // Put the aircraft below the centre by looking at a point ahead of it
      // on screen, so there is room to see where it is going. Perspective
      // makes the screen-to-ground mapping non-linear, so refine a few times
      // by measuring where the aircraft actually lands.
      if (currentShot.offset !== 0) {
        placeOnScreen(map, camera.center, currentShot.offset);
      }

      applied = {
        center: [...camera.center],
        zoom: camera.zoom,
        bearing: camera.bearing,
        pitch: camera.pitch,
        offset: currentShot.offset,
        width: canvas.clientWidth,
        height: canvas.clientHeight,
        view: readView(map),
      };
      lastZoom = map.getZoom();
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [map, isLoaded, locked]);

  if (!showControls) return null;

  return (
    <div
      className={cn(
        "absolute z-10 flex items-center gap-1 rounded-full border border-black/10 bg-white/95 p-1 font-mono text-[11px] text-slate-700 shadow-sm backdrop-blur",
        CONTROLS_POSITION_CLASSES[controlsPosition],
        className,
      )}
    >
      <div role="group" aria-label="Camera mode" className="flex gap-0.5">
        {FLIGHT_CHASE_CAMERA_MODES.map((option) => {
          const active = option === mode;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setMode(option);
                if (!locked) setLocked(true);
              }}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors",
                active
                  ? "bg-slate-950 text-white"
                  : "text-slate-600 hover:bg-black/5",
              )}
            >
              {MODE_LABELS[option]}
            </button>
          );
        })}
      </div>
      <span aria-hidden className="mx-0.5 h-4 w-px bg-black/10" />
      <button
        type="button"
        aria-pressed={locked}
        onClick={() => setLocked(!locked)}
        title={
          locked
            ? "Following the aircraft: drag the map to take over"
            : "Follow the aircraft again"
        }
        className={cn(
          "flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors",
          locked
            ? "text-emerald-700 hover:bg-black/5"
            : "bg-amber-500 text-white hover:bg-amber-600",
        )}
      >
        <LockGlyph locked={locked} />
        {locked ? "Following" : "Re-lock"}
      </button>
      {children}
    </div>
  );
}

function LockGlyph({ locked }: { locked: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={12}
      height={12}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {locked ? (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

export { FlightChaseCamera };
