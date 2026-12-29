"use client";

import { useEffect, useMemo, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useReducedMotion } from "framer-motion";

import { Map, useMap } from "@/components/ui/map";
import {
  DayNightTerminator,
  EtopsLayer,
  FlightChaseCamera,
  FlightRoute,
  FlightRoutes,
  FlightTracker,
  JetStreamLayer,
  NightLightsLayer,
  type EtopsRouteAnalysis,
  type FlightChaseCameraMode,
  type RouteWindComparison,
  type WindField,
} from "@/registry/flight";
import { SatelliteOrbit, SatelliteOrbits } from "@/registry/satellite-orbit";

import { useCoarseTime, useProgress, useTime } from "./clock";
import { mapStyles } from "./home-config";
import { NavLightsPlane } from "./nav-lights-plane";
import {
  departureOf,
  NETWORK,
  progressAt,
  RIDES,
  TRAFFIC,
  WIND_ROUTES,
  type EtopsRoute,
  type Layers,
  type NightFlight,
  type RideFlight,
  type SceneId,
  type WindRoute,
} from "./scenes";

type Theme = "light" | "dark";

const GLOBE = { type: "globe" } as const;

/** Per theme: the globe's ground, water, atmosphere, night and routes. */
const LOOK = {
  dark: {
    land: "#33435f",
    water: "#101b30",
    sky: { sky: "#05070b", horizon: "#3b6fb5", fog: "#05070b" },
    night: "#02040a",
    nightOpacity: 0.86,
    route: "#ffad42",
    highlight: "#ffd08a",
    remaining: "#7f8ca3",
    glow: 0.16,
    lights: "#ffd27a",
    wind: "#e8f1ff",
    etops: "#38bdf8",
    warning: "#ff5a5f",
  },
  light: {
    land: "#ffffff",
    water: "#cdd8e5",
    sky: { sky: "#f6f7f9", horizon: "#b9c9dc", fog: "#f6f7f9" },
    night: "#1c3768",
    nightOpacity: 0.42,
    route: "#d9730d",
    highlight: "#b45309",
    remaining: "#8d96a3",
    glow: 0.2,
    lights: "#c2570a",
    wind: "#0f172a",
    etops: "#0284c7",
    warning: "#dc2626",
  },
} as const;
type Look = (typeof LOOK)[Theme];

/** Eight minutes is two degrees of sun, a third of a twilight step. */
const TWILIGHT_OFFSETS = [-480_000, 0, 480_000];

const ORBITS = [
  { inclination: 51.6, ascendingNode: -28, name: "ISS" },
  { inclination: 97.4, ascendingNode: 38, name: "NOAA-20" },
  { inclination: 53, ascendingNode: -120, name: "Starlink" },
];

const airportDot = <span aria-hidden="true" className="home-airport" />;
const labelClass = "home-airport-label";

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

/**
 * Strips the basemap down to land and coastlines in the theme's colours,
 * adds an atmosphere rim, and hands the map over once it can be drawn.
 */
function GlobeStyle({
  look,
  onReady,
}: {
  look: Look;
  onReady: (map: MapLibreMap) => void;
}) {
  const { map, isLoaded } = useMap();
  useEffect(() => {
    if (!map || !isLoaded) return;
    const apply = () => {
      for (const layer of map.getStyle().layers ?? []) {
        if (layer.type === "symbol") {
          map.setLayoutProperty(layer.id, "visibility", "none");
        } else if (layer.type === "background") {
          map.setPaintProperty(layer.id, "background-color", look.land);
        } else if (layer.type === "fill" && layer.id.includes("water")) {
          map.setPaintProperty(layer.id, "fill-color", look.water);
        } else if (layer.type === "fill") {
          // Parks and forests read as stray patches on the recoloured land.
          map.setLayoutProperty(layer.id, "visibility", "none");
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
    // Start the attribution folded to its (i) button; it still opens.
    map
      .getContainer()
      .querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show")
      ?.classList.remove("maplibregl-compact-show");
    // The stage is decoration for screen readers until Explore opens it.
    map.getCanvas().tabIndex = -1;
    onReady(map);
    map.on("style.load", apply);
    return () => {
      map.off("style.load", apply);
    };
  }, [map, isLoaded, look, onReady]);
  return null;
}

/** Night and city lights: always mounted, so they sit under every scene. */
function Sky({
  look,
  night,
  lights,
}: {
  look: Look;
  night: boolean;
  lights: boolean;
}) {
  const time = useTime();
  // Each step repaints a world image, so the lights follow in small steps.
  const lightsTime = useCoarseTime(160);
  return (
    <>
      {/* Three shades a few minutes apart turn the twilight steps into a
          soft edge; together they add up to the look's opacity. */}
      {TWILIGHT_OFFSETS.map((offset) => (
        <DayNightTerminator
          key={offset}
          time={time + offset}
          color={look.night}
          opacity={night ? 1 - (1 - look.nightOpacity) ** (1 / 3) : 0}
          showLine={false}
          showSun={false}
        />
      ))}
      <NightLightsLayer time={lightsTime} opacity={lights ? 1 : 0} />
    </>
  );
}

function Plane({
  from,
  to,
  look,
  duration,
  size = 24,
}: {
  from: string;
  to: string;
  look: Look;
  duration: number;
  size?: number;
}) {
  return (
    <FlightRoute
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
        iconSize: size,
        iconClassName: "home-plane",
      }}
    />
  );
}

/** The world network of the first screen, with a few planes on it. */
function Network({ look, moving }: { look: Look; moving: boolean }) {
  return (
    <>
      {/* A wide, faint copy under each line reads as a glow. */}
      <FlightRoutes
        routes={NETWORK}
        color={look.route}
        width={9}
        opacity={look.glow}
        interactive={false}
        hoverEffect={false}
      />
      <FlightRoutes
        routes={NETWORK}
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
          ...(moving ? { duration: 18000 } : { progress: 0.42 }),
          icon: <NavLightsPlane blinking={moving} />,
          iconSize: 34,
          iconClassName: "home-plane",
        }}
      />
      {moving
        ? TRAFFIC.map((flight) => (
            <Plane
              key={`${flight.from}-${flight.to}`}
              look={look}
              {...flight}
            />
          ))
        : null}
    </>
  );
}

/** One overnight flight that the page's clock moves along its route. */
function NightScene({ flight, look }: { flight: NightFlight; look: Look }) {
  const time = useTime();
  const departure = departureOf(flight, time);
  const sunEvents = useMemo(
    () => ({
      departure: new Date(departure),
      durationMinutes: flight.minutes,
    }),
    [departure, flight.minutes],
  );
  return (
    <FlightRoute
      from={flight.from}
      to={flight.to}
      color={look.route}
      width={2.4}
      opacity={1}
      interactive={false}
      hoverEffect={false}
      showAirports
      showLabel
      labelClassName={labelClass}
      markerContent={airportDot}
      sunEvents={sunEvents}
      animate={{
        progress: progressAt(flight, time),
        icon: <NavLightsPlane />,
        iconSize: 34,
        iconClassName: "home-plane",
      }}
    />
  );
}

/** Wind already fetched on this visit, so coming back costs no request. */
const windCache: Record<string, WindField> = {};

function Wind({
  route,
  look,
  settled,
  onStatus,
}: {
  route: WindRoute;
  look: Look;
  settled: boolean;
  onStatus: (loaded: boolean) => void;
}) {
  return (
    <JetStreamLayer
      bounds={route.bounds}
      // A coarse grid keeps a visit inside Open-Meteo's free request limit.
      step={6}
      field={windCache[route.id]}
      streamlineColor={look.wind}
      streamlineOpacity={0.7}
      speedOpacity={0.7}
      particleCount={700}
      // Trails restart on every camera move, so draw them once it rests.
      showStreamlines={settled}
      onLoad={(field) => {
        windCache[route.id] = field;
        onStatus(true);
      }}
      onError={() => onStatus(false)}
    />
  );
}

function RideScene({
  ride,
  look,
  mode,
  locked,
  onLockedChange,
}: {
  ride: RideFlight;
  look: Look;
  mode: FlightChaseCameraMode;
  locked: boolean;
  onLockedChange: (locked: boolean) => void;
}) {
  const progress = useProgress();
  return (
    <>
      <FlightTracker
        from={ride.from}
        to={ride.to}
        progress={progress}
        completedColor={look.route}
        remainingColor={look.remaining}
        showLabel={false}
        showInfo={false}
        icon={
          <span className="home-plane block size-14">
            <NavLightsPlane />
          </span>
        }
      />
      <FlightChaseCamera
        from={ride.from}
        to={ride.to}
        progress={progress}
        mode={mode}
        locked={locked}
        onLockedChange={onLockedChange}
        showControls={false}
      />
    </>
  );
}

export type HomeGlobeProps = {
  scene: SceneId;
  explore: boolean;
  /** The camera has arrived and rests. */
  settled: boolean;
  layers: Layers;
  nightFlight: NightFlight;
  windRoute: WindRoute;
  /** Changes to fetch the wind again after a failure. */
  windAttempt: number;
  etopsRoute: EtopsRoute;
  etopsMinutes: number;
  ride: RideFlight | null;
  rideMode: FlightChaseCameraMode;
  rideLocked: boolean;
  onReady: (map: MapLibreMap) => void;
  onWinds: (route: string, winds: RouteWindComparison) => void;
  onWindStatus: (loaded: boolean) => void;
  onEtops: (analysis: EtopsRouteAnalysis | null) => void;
  onRideLockedChange: (locked: boolean) => void;
};

/**
 * The page's one globe: a CARTO basemap that every section redraws with
 * flightcn's own components.
 */
export function HomeGlobe({
  scene,
  explore,
  settled,
  layers,
  nightFlight,
  windRoute,
  windAttempt,
  etopsRoute,
  etopsMinutes,
  ride,
  rideMode,
  rideLocked,
  onReady,
  onWinds,
  onWindStatus,
  onEtops,
  onRideLockedChange,
}: HomeGlobeProps) {
  const moving = !useReducedMotion();
  const look = LOOK[useDocumentTheme()];
  // The switches belong to the code section and to Explore.
  const free = !ride && (explore || scene === "code");
  const only = (id: SceneId) => !ride && !explore && scene === id;
  const windsAloft = useMemo(
    () => ({
      onWindsChange: (winds: RouteWindComparison | null) => {
        if (winds) onWinds(windRoute.id, winds);
      },
    }),
    [onWinds, windRoute.id],
  );

  return (
    <Map
      className="h-full w-full"
      styles={mapStyles}
      projection={GLOBE}
      center={[126, 24]}
      zoom={1.5}
      minZoom={-1}
      maxZoom={7}
      dragPan={false}
      dragRotate={false}
      scrollZoom={false}
      boxZoom={false}
      doubleClickZoom={false}
      keyboard={false}
      touchZoomRotate={false}
      touchPitch={false}
      attributionControl={{ compact: true }}
    >
      <GlobeStyle look={look} onReady={onReady} />
      <Sky
        look={look}
        night={free ? layers.night : true}
        lights={free ? layers.lights : true}
      />

      {/* Siblings share one key space, so every key names its layer. */}
      {only("wind") || (free && layers.wind) ? (
        <Wind
          key={`wind-${only("wind") ? windRoute.id : WIND_ROUTES[0].id}-${windAttempt}`}
          route={only("wind") ? windRoute : WIND_ROUTES[0]}
          look={look}
          settled={settled}
          onStatus={onWindStatus}
        />
      ) : null}
      {only("wind") ? (
        <FlightRoute
          key={`wind-route-${windRoute.id}-${windAttempt}`}
          from={windRoute.from}
          to={windRoute.to}
          color={look.route}
          width={2.6}
          opacity={1}
          interactive={false}
          hoverEffect={false}
          showAirports
          showLabel
          labelClassName={labelClass}
          markerContent={airportDot}
          windsAloft={windsAloft}
        />
      ) : null}

      {only("etops") || (free && layers.etops) ? (
        <EtopsLayer
          key={`etops-${only("etops") ? etopsRoute.id : "free"}`}
          etopsMinutes={only("etops") ? etopsMinutes : 120}
          from={only("etops") ? etopsRoute.from : "TPE"}
          to={only("etops") ? etopsRoute.to : "SFO"}
          circles="route"
          color={look.etops}
          fillOpacity={0.12}
          routeColor={look.route}
          warningColor={look.warning}
          showLabels={only("etops")}
          interactive={only("etops")}
          onAnalysisChange={only("etops") ? onEtops : undefined}
        />
      ) : null}

      {only("hero") || only("start") || (free && layers.routes) ? (
        <Network look={look} moving={moving} />
      ) : null}
      {only("night") ? (
        <NightScene
          key={`night-${nightFlight.id}`}
          flight={nightFlight}
          look={look}
        />
      ) : null}
      {only("ride") ? (
        <>
          <FlightRoutes
            routes={RIDES}
            color={look.route}
            width={2}
            opacity={0.9}
            interactive={false}
            hoverEffect={false}
            showAirports
            showLabel
            labelClassName={labelClass}
            markerContent={airportDot}
          />
          {moving
            ? RIDES.map((flight, index) => (
                <Plane
                  key={flight.id}
                  look={look}
                  from={flight.from}
                  to={flight.to}
                  duration={20000 + index * 4000}
                  size={30}
                />
              ))
            : null}
        </>
      ) : null}
      {only("orbit") ? (
        <SatelliteOrbits
          orbits={ORBITS}
          showLabel
          animate={moving ? { duration: 16000 } : false}
        />
      ) : null}
      {free && layers.orbit ? (
        <SatelliteOrbit
          inclination={51.6}
          name="ISS"
          showLabel
          animate={moving ? { duration: 16000 } : false}
        />
      ) : null}

      {ride ? (
        <RideScene
          key={`ride-${ride.id}`}
          ride={ride}
          look={look}
          mode={rideMode}
          locked={rideLocked}
          onLockedChange={onRideLockedChange}
        />
      ) : null}
    </Map>
  );
}
