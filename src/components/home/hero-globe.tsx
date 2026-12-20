"use client";

import { useCallback, useEffect, useState } from "react";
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

const ROUTES: readonly FlightRouteData[] = [
  { from: "TPE", to: "LHR" },
  { from: "SIN", to: "SYD" },
  { from: "HND", to: "LAX" },
  { from: "ICN", to: "JFK" },
  { from: "SIN", to: "DXB" },
  { from: "TPE", to: "SIN" },
];

/** Per theme: the globe's ground, water, atmosphere and route colours. */
const LOOK = {
  dark: {
    land: "#141a26",
    water: "#05070b",
    sky: { sky: "#05070b", horizon: "#1b2a44", fog: "#05070b" },
    route: "#ffad42",
    highlight: "#ffd08a",
    glow: 0.16,
  },
  light: {
    land: "#ffffff",
    water: "#dde4ec",
    sky: { sky: "#f6f7f9", horizon: "#cfd9e5", fog: "#f6f7f9" },
    route: "#e07a12",
    highlight: "#b45309",
    glow: 0.14,
  },
} as const;

const airportDot = (
  <span
    aria-hidden="true"
    className="block size-2.5 rounded-full border-2 border-white bg-orange-600 shadow-[0_0_0_4px_rgb(217_115_13/0.2)] dark:border-[#05070b] dark:bg-[#ffe2b0] dark:shadow-[0_0_0_4px_rgb(255_173_66/0.28),0_0_14px_rgb(255_173_66/0.7)]"
  />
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
  return w < 640 ? 1.05 : w < 1024 ? 1.45 : w < 1440 ? 1.85 : 2.05;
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
    map.on("style.load", apply);
    map.once("idle", onFirstFrame);
    return () => {
      map.off("style.load", apply);
      map.off("idle", onFirstFrame);
    };
  }, [map, isLoaded, theme, onFirstFrame]);
  return null;
}

/**
 * The home hero's globe. Day: a white globe with amber routes. Night:
 * CARTO Dark Matter with NASA's Black Marble city lights. A plane with
 * navigation lights flies TPE → SFO. The globe fades in once its first
 * frame (and, at night, the city lights) is drawn, so nothing pops in.
 */
export function HeroGlobe() {
  const reducedMotion = useReducedMotion();
  const zoom = useGlobeZoom();
  const theme = useDocumentTheme();
  const look = LOOK[theme];

  const [mapDrawn, setMapDrawn] = useState(false);
  const [lightsDrawn, setLightsDrawn] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const onFirstFrame = useCallback(() => setMapDrawn(true), []);

  // Never wait on the imagery for long: show the globe after 3 s regardless.
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  const visible = timedOut || (mapDrawn && (theme === "light" || lightsDrawn));

  return (
    <div
      className={cn(
        "h-full w-full transition-[opacity,transform] duration-[1200ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
        visible ? "scale-100 opacity-100" : "scale-[0.97] opacity-0",
      )}
    >
      <Map
        className="h-full w-full"
        styles={mapStyles}
        projection={{ type: "globe" }}
        center={CENTER}
        zoom={zoom}
        viewport={{ center: CENTER, zoom }}
        onViewportChange={() => {}}
        interactive={false}
        attributionControl={{ compact: true }}
      >
        <GlobeStyle theme={theme} onFirstFrame={onFirstFrame} />
        {theme === "dark" ? (
          <NightLightsLayer
            time={NIGHT_OVER_ASIA}
            opacity={1}
            detail={4}
            threshold={0.1}
            onLoad={() => setLightsDrawn(true)}
            onError={() => setLightsDrawn(true)}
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
          opacity={0.9}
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
      </Map>
    </div>
  );
}
