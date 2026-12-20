"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

import { Map, useMap } from "@/components/ui/map";
import {
  FlightRoute,
  FlightRoutes,
  NightLightsLayer,
  type FlightRouteData,
} from "@/registry/flight";
import { mapStyles } from "./home-config";

/** Night falls on East Asia and the Pacific: Taipei is at 10 PM. */
const NIGHT_OVER_ASIA = "2026-12-20T14:00:00Z";

const AMBER = "#ffad42";

const ROUTES: readonly FlightRouteData[] = [
  { from: "TPE", to: "LHR" },
  { from: "SIN", to: "SYD" },
  { from: "HND", to: "LAX" },
  { from: "ICN", to: "JFK" },
  { from: "SIN", to: "DXB" },
  { from: "TPE", to: "SIN" },
];

const airportDot = (
  <span
    aria-hidden="true"
    className="block size-2.5 rounded-full border-2 border-[#05070b] bg-[#ffe2b0] shadow-[0_0_0_4px_rgb(255_173_66/0.28),0_0_14px_rgb(255_173_66/0.7)]"
  />
);

/**
 * Strips Dark Matter down to land and coastlines on a night-sky ground,
 * so the lights and routes carry the picture, and adds an atmosphere rim.
 */
function NightGlobeStyle() {
  const { map, isLoaded } = useMap();
  useEffect(() => {
    if (!map || !isLoaded) return;
    const apply = () => {
      for (const layer of map.getStyle().layers ?? []) {
        if (layer.type === "symbol") {
          map.setLayoutProperty(layer.id, "visibility", "none");
        } else if (layer.type === "background") {
          map.setPaintProperty(layer.id, "background-color", "#141a26");
        } else if (layer.type === "fill" && layer.id.includes("water")) {
          map.setPaintProperty(layer.id, "fill-color", "#05070b");
        }
      }
      map.setSky({
        "sky-color": "#05070b",
        "horizon-color": "#1b2a44",
        "fog-color": "#05070b",
        "atmosphere-blend": 0.9,
      });
    };
    apply();
    map.on("style.load", apply);
    return () => {
      map.off("style.load", apply);
    };
  }, [map, isLoaded]);
  return null;
}

/** Zoom that keeps the whole globe in view at each breakpoint. */
function useGlobeZoom() {
  const [zoom, setZoom] = useState(1.9);
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      setZoom(w < 640 ? 1.05 : w < 1024 ? 1.45 : w < 1440 ? 1.85 : 2.05);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return zoom;
}

/**
 * The home hero's globe: CARTO Dark Matter on a globe projection, NASA's
 * Black Marble city lights on the night side, and amber great-circle
 * routes with a soft glow. Decorative, so it takes no input.
 */
export function HeroGlobe() {
  const reducedMotion = useReducedMotion();
  const zoom = useGlobeZoom();

  return (
    <Map
      className="h-full w-full"
      theme="dark"
      styles={mapStyles}
      projection={{ type: "globe" }}
      center={[126, 24]}
      zoom={zoom}
      viewport={{ center: [126, 24], zoom }}
      onViewportChange={() => {}}
      interactive={false}
      attributionControl={{ compact: true }}
    >
      <NightGlobeStyle />
      <NightLightsLayer
        time={NIGHT_OVER_ASIA}
        opacity={1}
        detail={4}
        threshold={0.1}
      />
      {/* A wide, faint copy under each line reads as a glow. */}
      <FlightRoutes
        routes={ROUTES}
        color={AMBER}
        width={9}
        opacity={0.16}
        interactive={false}
        hoverEffect={false}
      />
      <FlightRoutes
        routes={ROUTES}
        color={AMBER}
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
        color="#ffd08a"
        width={2.2}
        opacity={1}
        interactive={false}
        hoverEffect={false}
        showAirports
        markerContent={airportDot}
        animate={reducedMotion ? { progress: 0.42 } : { duration: 16000 }}
      />
    </Map>
  );
}
