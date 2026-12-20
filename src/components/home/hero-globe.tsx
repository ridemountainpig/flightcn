"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

import { Map, useMap } from "@/components/ui/map";
import {
  FlightRoute,
  FlightRoutes,
  NightLightsLayer,
  type FlightRouteData,
} from "@/registry/flight";
import { cn } from "@/lib/utils";
import { mapStyles } from "./home-config";
import { NavLightsPlane } from "./nav-lights-plane";

type Theme = "light" | "dark";

/** Night falls on East Asia and the Pacific: Taipei is at 10 PM. */
const NIGHT_OVER_ASIA = "2026-12-20T14:00:00Z";

const CENTER: [number, number] = [126, 24];

/** Spin speed of the idle globe, in degrees of longitude per second. */
const SPIN_DEG_PER_SEC = 4;
/** How long the globe waits after a drag before it spins again. */
const RESUME_AFTER_MS = 2500;

/** Routes on every side of the globe, so there is always one in view. */
const ROUTES: readonly FlightRouteData[] = [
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

/** Planes besides the hero TPE → SFO flight, each on its own clock. */
const TRAFFIC = [
  { from: "LHR", to: "JFK", duration: 22000 },
  { from: "SIN", to: "DXB", duration: 26000 },
  { from: "LAX", to: "SYD", duration: 30000 },
] as const;

/** Per theme: the globe's ground, water, atmosphere and route colours. */
const LOOK = {
  dark: {
    land: "#1a2233",
    water: "#05070b",
    sky: { sky: "#05070b", horizon: "#1b2a44", fog: "#05070b" },
    route: "#ffad42",
    highlight: "#ffd08a",
    glow: 0.16,
  },
  light: {
    land: "#ffffff",
    water: "#cdd8e5",
    sky: { sky: "#f6f7f9", horizon: "#b9c9dc", fog: "#f6f7f9" },
    route: "#d9730d",
    highlight: "#b45309",
    glow: 0.2,
  },
} as const;

/** An airport: a lit dot with a ring that pings outward. */
const airportDot = (
  <span aria-hidden="true" className="hero-airport relative block size-3">
    <span className="hero-airport-ping absolute inset-0 rounded-full" />
    <span className="absolute inset-0 rounded-full border-2 border-white bg-[#c2410c] shadow-[0_1px_4px_rgb(14_20_32/0.35)] dark:border-[#05070b] dark:bg-[#ffe2b0] dark:shadow-[0_0_0_4px_rgb(255_173_66/0.28),0_0_14px_rgb(255_173_66/0.7)]" />
  </span>
);

function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** The theme class on <html>, kept in sync with the header toggle. */
function useDocumentTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readTheme()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);
  return theme;
}

/** Zoom that keeps the whole globe in view at the current width. */
function globeZoom() {
  const w = window.innerWidth;
  return w < 640 ? 1.45 : w < 1024 ? 1.7 : w < 1440 ? 2.0 : 2.25;
}

function useGlobeZoom() {
  // Read on the first render, so the globe never starts at one zoom and
  // jumps to another.
  const [zoom, setZoom] = useState(globeZoom);
  useEffect(() => {
    const update = () => setZoom(globeZoom());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return zoom;
}

/**
 * Turns the globe slowly when nobody is touching it. A drag spins it by hand
 * (with inertia); the idle spin picks up again a moment later, from wherever
 * the globe was left. Paused while off screen, in a hidden tab, or for
 * reduced motion. Also applies the responsive zoom.
 */
function GlobeMotion({ zoom, spin }: { zoom: number; spin: boolean }) {
  const { map, isLoaded } = useMap();
  const zoomRef = useRef(zoom);

  useEffect(() => {
    if (!map || zoomRef.current === zoom) return;
    zoomRef.current = zoom;
    map.easeTo({ zoom, duration: 600 });
  }, [map, zoom]);

  useEffect(() => {
    if (!map || !isLoaded) return;
    // The globe is decoration for screen readers: keep it out of tab order.
    map.getCanvas().tabIndex = -1;
    if (!spin) return;

    let frame = 0;
    let last = 0;
    let held = false;
    let resumeAt = 0;
    let onScreen = true;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = last ? Math.min(now - last, 64) : 0;
      last = now;
      if (held || !onScreen || document.hidden || now < resumeAt) return;
      if (map.isMoving()) return;
      const center = map.getCenter();
      // Drift back toward a gentle tilt after a drag moved it north or south.
      const lat =
        center.lat + (CENTER[1] - center.lat) * Math.min(dt / 4000, 1);
      map.jumpTo({
        center: [center.lng - (SPIN_DEG_PER_SEC * dt) / 1000, lat],
      });
    };

    const hold = () => {
      held = true;
    };
    const release = () => {
      held = false;
      resumeAt = performance.now() + RESUME_AFTER_MS;
    };
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
    });
    observer.observe(map.getContainer());

    map.on("mousedown", hold);
    map.on("touchstart", hold);
    map.on("dragstart", hold);
    map.on("dragend", release);
    map.on("mouseup", release);
    map.on("touchend", release);
    map.on("touchcancel", release);
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      map.off("mousedown", hold);
      map.off("touchstart", hold);
      map.off("dragstart", hold);
      map.off("dragend", release);
      map.off("mouseup", release);
      map.off("touchend", release);
      map.off("touchcancel", release);
    };
  }, [map, isLoaded, spin]);

  return null;
}

/** Drag to turn the globe wherever there is a mouse or pen. */
function canDrag() {
  return window.matchMedia("(any-pointer: fine)").matches;
}

/**
 * Keeps touches away from MapLibre, whose drag handler would otherwise
 * take a finger pan and block page scrolling: the globe turns by mouse
 * only, and a swipe over it scrolls the page.
 */
function TouchPassthrough() {
  const { map } = useMap();
  useEffect(() => {
    if (!map) return;
    const container = map.getContainer();
    const shield = (event: TouchEvent) => event.stopPropagation();
    const types = ["touchstart", "touchmove", "touchend", "touchcancel"];
    for (const type of types) {
      container.addEventListener(type, shield as EventListener, {
        capture: true,
      });
    }
    return () => {
      for (const type of types) {
        container.removeEventListener(type, shield as EventListener, {
          capture: true,
        });
      }
    };
  }, [map]);
  return null;
}

/**
 * Strips the basemap down to land and coastlines in the theme's colours,
 * adds an atmosphere rim, and reports the first fully drawn frame.
 */
function GlobeStyle({
  theme,
  onFirstFrame,
}: {
  theme: Theme;
  onFirstFrame: () => void;
}) {
  const { map, isLoaded } = useMap();
  useEffect(() => {
    if (!map || !isLoaded) return;
    const look = LOOK[theme];
    const apply = () => {
      for (const layer of map.getStyle().layers ?? []) {
        if (layer.type === "symbol") {
          map.setLayoutProperty(layer.id, "visibility", "none");
        } else if (layer.type === "background") {
          map.setPaintProperty(layer.id, "background-color", look.land);
        } else if (layer.type === "fill" && layer.id.includes("water")) {
          map.setPaintProperty(layer.id, "fill-color", look.water);
        }
      }
      map.setSky({
        "sky-color": look.sky.sky,
        "horizon-color": look.sky.horizon,
        "fog-color": look.sky.fog,
        "atmosphere-blend": 0.9,
      });
    };
    apply();
    // Start the attribution folded to its (i) button so it does not sit
    // across the globe; tapping it still opens the credits.
    map
      .getContainer()
      .querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show")
      ?.classList.remove("maplibregl-compact-show");
    // The globe never goes idle once it spins, so watch for the first frame
    // whose basemap tiles are all in instead.
    const onRender = () => {
      if (!map.areTilesLoaded()) return;
      map.off("render", onRender);
      onFirstFrame();
    };
    map.on("style.load", apply);
    map.on("render", onRender);
    onRender();
    return () => {
      map.off("style.load", apply);
      map.off("render", onRender);
    };
  }, [map, isLoaded, theme, onFirstFrame]);
  return null;
}

/**
 * The home hero's globe. Day: a white globe with amber routes. Night:
 * CARTO Dark Matter with NASA's Black Marble city lights. It spins slowly
 * and can be dragged. A plane with navigation lights flies TPE → SFO while
 * smaller traffic crosses the other side. The globe fades in as soon as its
 * basemap is drawn; the city lights then fade in on their own.
 */
export function HeroGlobe() {
  const reducedMotion = useReducedMotion();
  const zoom = useGlobeZoom();
  const [draggable] = useState(canDrag);
  const theme = useDocumentTheme();
  const look = LOOK[theme];

  const [mapDrawn, setMapDrawn] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const onFirstFrame = useCallback(() => setMapDrawn(true), []);

  // Never wait on the tiles for long: show the globe after 1.5 s regardless.
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 1500);
    return () => clearTimeout(timer);
  }, []);

  const visible = timedOut || mapDrawn;

  return (
    <div
      className={cn(
        "h-full w-full transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
        visible ? "scale-100 opacity-100" : "scale-[0.97] opacity-0",
      )}
    >
      <Map
        className="h-full w-full [&_.maplibregl-canvas]:[touch-action:pan-y_pinch-zoom]! [&_.maplibregl-canvas-container]:[touch-action:pan-y_pinch-zoom]!"
        styles={mapStyles}
        projection={{ type: "globe" }}
        center={CENTER}
        zoom={zoom}
        interactive={draggable}
        dragPan={draggable}
        dragRotate={false}
        scrollZoom={false}
        boxZoom={false}
        doubleClickZoom={false}
        keyboard={false}
        touchZoomRotate={false}
        touchPitch={false}
        attributionControl={{ compact: true }}
      >
        <GlobeStyle theme={theme} onFirstFrame={onFirstFrame} />
        <GlobeMotion zoom={zoom} spin={!reducedMotion} />
        <TouchPassthrough />
        {theme === "dark" ? (
          <NightLightsLayer
            time={NIGHT_OVER_ASIA}
            opacity={1}
            detail={4}
            threshold={0.1}
          />
        ) : null}
        {/* A wide, faint copy under each line reads as a glow. */}
        <FlightRoutes
          routes={ROUTES}
          color={look.route}
          width={9}
          opacity={look.glow}
          interactive={false}
          hoverEffect={false}
        />
        <FlightRoutes
          routes={ROUTES}
          color={look.route}
          width={1.6}
          opacity={1}
          interactive={false}
          hoverEffect={false}
          showAirports
          markerContent={airportDot}
        />
        <FlightRoute
          from="TPE"
          to="SFO"
          color={look.highlight}
          width={2.2}
          opacity={1}
          interactive={false}
          hoverEffect={false}
          showAirports
          markerContent={airportDot}
          animate={{
            ...(reducedMotion ? { progress: 0.42 } : { duration: 18000 }),
            icon: <NavLightsPlane blinking={!reducedMotion} />,
            iconSize: 34,
            iconClassName:
              "text-slate-950 drop-shadow-[0_2px_6px_rgb(0_0_0/0.35)]",
          }}
        />
        {reducedMotion
          ? null
          : TRAFFIC.map(({ from, to, duration }) => (
              <FlightRoute
                key={`${from}-${to}`}
                from={from}
                to={to}
                color={look.route}
                width={0}
                opacity={0}
                interactive={false}
                hoverEffect={false}
                animate={{
                  duration,
                  icon: <NavLightsPlane />,
                  iconSize: 24,
                  iconClassName:
                    "text-slate-800 drop-shadow-[0_1px_4px_rgb(0_0_0/0.3)]",
                }}
              />
            ))}
      </Map>
    </div>
  );
}
