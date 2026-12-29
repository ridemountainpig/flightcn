"use client";

import { useEffect, useMemo, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useReducedMotion } from "framer-motion";

import { Map, useMap } from "@/components/ui/map";
import {
  EtopsLayer,
  FlightChaseCamera,
  FlightAirport,
  FlightRoute,
  FlightTracker,
  JetStreamLayer,
  type FlightChaseCameraMode,
  type RouteWindComparison,
  type WindField,
} from "@/registry/flight";
import { SatelliteOrbit } from "@/registry/satellite-orbit";

import { DAY, useProgress, useTime } from "./clock";
import { Fade } from "./fade";
import { mapStyles } from "./home-config";
import { NavLightsPlane } from "./nav-lights-plane";
import { NightSky } from "./night-sky";
import { RouteLines } from "./route-lines";
import {
  NETWORK,
  progressAt,
  RIDES,
  TRAFFIC,
  WIND_ROUTES,
  type Layers,
  type NightFlight,
  type RideFlight,
  type SceneId,
  type WindRoute,
} from "./scenes";

type Theme = "light" | "dark";

const GLOBE = { type: "globe" } as const;

/**
 * One basemap for both themes, recoloured below. Changing styles would drop
 * every layer and tile, so the theme toggle would blank the globe.
 */
const BASEMAP_STYLES = { dark: mapStyles.dark, light: mapStyles.dark };
const BORDERS = new Set(["boundary_country_inner", "boundary_state"]);

/** Per theme: the globe's ground, water, atmosphere, night and routes. */
const LOOK = {
  dark: {
    land: "#33435f",
    water: "#101b30",
    border: "#5d6b84",
    sky: { sky: "#05070b", horizon: "#3b6fb5", fog: "#05070b" },
    night: {
      color: "#02040a",
      opacity: 0.86,
      dusk: "#ff8a4c",
      duskOpacity: 0.05,
      lights: "#ffd27a",
    },
    route: "#ffad42",
    highlight: "#ffd08a",
    remaining: "#7f8ca3",
    glow: 0.16,
    airport: "#ffe2b0",
    airportRing: "#05070b",
    wind: "#e8f1ff",
    etops: "#38bdf8",
    warning: "#ff5a5f",
  },
  light: {
    land: "#ffffff",
    water: "#cdd8e5",
    border: "#dfd5d4",
    sky: { sky: "#f6f7f9", horizon: "#b9c9dc", fog: "#f6f7f9" },
    night: {
      color: "#1c3768",
      opacity: 0.44,
      dusk: "#ff9a5c",
      duskOpacity: 0.16,
      lights: "#c2570a",
    },
    route: "#d9730d",
    highlight: "#b45309",
    remaining: "#8d96a3",
    glow: 0.2,
    airport: "#c2410c",
    airportRing: "#ffffff",
    wind: "#0f172a",
    etops: "#0284c7",
    warning: "#dc2626",
  },
} as const;
type Look = (typeof LOOK)[Theme];

/** The hero's own flight, drawn brighter than the network. */
const FEATURED = [{ from: "TPE", to: "SFO" }] as const;
const RIDE_AIRPORTS = [...new Set(RIDES.flatMap(({ from, to }) => [from, to]))];

const airportDot = <span aria-hidden="true" className="home-airport" />;
const airportGone = (
  <span aria-hidden="true" className="home-airport home-gone" />
);
/** Airports that come and go with their scene's lines. */
const airportLook = (shown: boolean) => ({
  labelClassName: shown ? "home-airport-label" : "home-airport-label home-gone",
  markerContent: shown ? airportDot : airportGone,
});
const planeClass = (shown: boolean) =>
  shown ? "home-plane" : "home-plane home-gone";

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
      for (const layer of map.getStyle()?.layers ?? []) {
        // The basemap is the only vector source; scenes keep their colours.
        if (layer.type === "background") {
          map.setPaintProperty(layer.id, "background-color", look.land);
        } else if (map.getSource(layer.source)?.type !== "vector") {
          continue;
        } else if (layer.id === "water") {
          map.setPaintProperty(layer.id, "fill-color", look.water);
        } else if (BORDERS.has(layer.id)) {
          map.setPaintProperty(layer.id, "line-color", look.border);
        } else {
          // Roads, parks and labels read as stray marks at this distance.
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
  }, [map, isLoaded, look]);

  // Once only: a theme change must not take focus from an open Explore.
  useEffect(() => {
    if (!map || !isLoaded) return;
    // Start the attribution folded to its (i) button; it still opens.
    map
      .getContainer()
      .querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show")
      ?.classList.remove("maplibregl-compact-show");
    // The stage is decoration for screen readers until Explore opens it.
    map.getCanvas().tabIndex = -1;
    onReady(map);
  }, [map, isLoaded, onReady]);
  return null;
}

function Plane({
  from,
  to,
  look,
  duration,
  size = 24,
  shown,
}: {
  from: string;
  to: string;
  look: Look;
  duration: number;
  size?: number;
  shown: boolean;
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
        iconClassName: planeClass(shown),
      }}
    />
  );
}

/** The world network of the first screen, with a few planes on it. */
function Network({
  look,
  moving,
  shown,
}: {
  look: Look;
  moving: boolean;
  shown: boolean;
}) {
  return (
    <>
      <RouteLines
        routes={NETWORK}
        color={look.route}
        glow={look.glow}
        width={1.6}
        airportColor={look.airport}
        airportRing={look.airportRing}
        shown={shown}
      />
      <RouteLines
        routes={FEATURED}
        color={look.highlight}
        glow={look.glow}
        width={2.2}
        airportColor={look.airport}
        airportRing={look.airportRing}
        shown={shown}
      />
      <FlightRoute
        from="TPE"
        to="SFO"
        width={0}
        opacity={0}
        interactive={false}
        hoverEffect={false}
        animate={{
          ...(moving ? { duration: 18000 } : { progress: 0.42 }),
          icon: <NavLightsPlane blinking={moving} />,
          iconSize: 34,
          iconClassName: planeClass(shown),
        }}
      />
      {moving
        ? TRAFFIC.map((flight) => (
            <Plane
              key={`${flight.from}-${flight.to}`}
              look={look}
              shown={shown}
              {...flight}
            />
          ))
        : null}
    </>
  );
}

/** One overnight flight that the page's clock moves along its route. */
function NightScene({
  flight,
  look,
  shown,
}: {
  flight: NightFlight;
  look: Look;
  shown: boolean;
}) {
  const time = useTime();
  // The same trip that progressAt flies: the last one to have left.
  const departs = flight.departs * 60_000;
  const departure = Math.floor((time - departs) / DAY) * DAY + departs;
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
      opacity={shown ? 1 : 0}
      interactive={false}
      hoverEffect={false}
      showAirports
      showLabel
      {...airportLook(shown)}
      sunEvents={sunEvents}
      animate={{
        progress: progressAt(flight, time),
        icon: <NavLightsPlane />,
        iconSize: 34,
        iconClassName: planeClass(shown),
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
  shown,
  onStatus,
}: {
  route: WindRoute;
  look: Look;
  settled: boolean;
  shown: boolean;
  onStatus?: (loaded: boolean) => void;
}) {
  return (
    <JetStreamLayer
      bounds={route.bounds}
      // A coarse grid keeps a visit inside Open-Meteo's free request limit.
      step={6}
      field={windCache[route.id]}
      streamlineColor={look.wind}
      streamlineOpacity={0.7}
      speedOpacity={shown ? 0.7 : 0}
      particleCount={700}
      // Trails restart on every camera move, so draw them once it rests.
      showStreamlines={settled && shown}
      onLoad={(field) => {
        windCache[route.id] = field;
        onStatus?.(true);
      }}
      onError={() => onStatus?.(false)}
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
  /** The page has scrolled over the globe. */
  covered: boolean;
  /** The camera has arrived and rests. */
  settled: boolean;
  layers: Layers;
  nightFlight: NightFlight;
  windRoute: WindRoute;
  /** Changes to fetch the wind again after a failure. */
  windAttempt: number;
  ride: RideFlight | null;
  rideMode: FlightChaseCameraMode;
  rideLocked: boolean;
  onReady: (map: MapLibreMap) => void;
  onWinds: (route: string, winds: RouteWindComparison) => void;
  onWindStatus: (loaded: boolean) => void;
  onRideLockedChange: (locked: boolean) => void;
};

/**
 * The page's one globe: a CARTO basemap that every section redraws with
 * flightcn's own components.
 */
export function HomeGlobe({
  scene,
  explore,
  covered,
  settled,
  layers,
  nightFlight,
  windRoute,
  windAttempt,
  ride,
  rideMode,
  rideLocked,
  onReady,
  onWinds,
  onWindStatus,
  onRideLockedChange,
}: HomeGlobeProps) {
  const moving = !useReducedMotion();
  const look = LOOK[useDocumentTheme()];
  // The switches belong to the code section and to Explore.
  const free = !ride && !covered && (explore || scene === "code");
  const only = (id: SceneId) => !ride && !explore && !covered && scene === id;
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
      styles={BASEMAP_STYLES}
      projection={GLOBE}
      center={[126, 24]}
      zoom={1.5}
      minZoom={-1}
      maxZoom={7}
      // Past two pixels per point, the extra ones cost more than they show.
      pixelRatio={Math.min(window.devicePixelRatio || 1, 2)}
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
      <NightSky
        look={look.night}
        night={free ? layers.night : true}
        lights={free ? layers.lights : true}
      />

      {/* Two layers, so leaving one ocean never fetches the other's wind. */}
      <Fade on={only("wind")}>
        {(shown) => (
          <Wind
            key={`${windRoute.id}-${windAttempt}`}
            route={windRoute}
            look={look}
            settled={settled}
            shown={shown}
            // A layer on its way out no longer speaks for the page.
            onStatus={only("wind") ? onWindStatus : undefined}
          />
        )}
      </Fade>
      <Fade on={free && layers.wind}>
        {(shown) => (
          <Wind
            route={WIND_ROUTES[0]}
            look={look}
            settled={settled}
            shown={shown}
            onStatus={free && layers.wind ? onWindStatus : undefined}
          />
        )}
      </Fade>
      <Fade on={only("wind")}>
        {(shown) => (
          <FlightRoute
            key={`${windRoute.id}-${windAttempt}`}
            from={windRoute.from}
            to={windRoute.to}
            color={look.route}
            width={2.6}
            opacity={shown ? 1 : 0}
            interactive={false}
            hoverEffect={false}
            showAirports
            showLabel
            {...airportLook(shown)}
            windsAloft={windsAloft}
          />
        )}
      </Fade>

      {free && layers.etops ? (
        <EtopsLayer
          etopsMinutes={120}
          from="TPE"
          to="SFO"
          circles="route"
          color={look.etops}
          fillOpacity={0.12}
          routeColor={look.route}
          warningColor={look.warning}
          showLabels={false}
          interactive={false}
        />
      ) : null}

      <Fade on={only("hero") || (free && layers.routes)}>
        {(shown) => <Network look={look} moving={moving} shown={shown} />}
      </Fade>
      <Fade on={only("night")}>
        {(shown) => (
          <NightScene
            key={nightFlight.id}
            flight={nightFlight}
            look={look}
            shown={shown}
          />
        )}
      </Fade>
      <Fade on={only("ride")}>
        {(shown) => (
          <>
            <RouteLines
              routes={RIDES}
              color={look.route}
              glow={look.glow}
              width={2}
              shown={shown}
            />
            {RIDE_AIRPORTS.map((code) => (
              <FlightAirport
                key={code}
                code={code}
                showLabel
                {...airportLook(shown)}
              />
            ))}
            {moving
              ? RIDES.map((flight, index) => (
                  <Plane
                    key={flight.id}
                    look={look}
                    from={flight.from}
                    to={flight.to}
                    duration={20000 + index * 4000}
                    size={30}
                    shown={shown}
                  />
                ))
              : null}
          </>
        )}
      </Fade>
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
