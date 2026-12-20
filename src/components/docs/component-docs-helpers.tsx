import { useEffect, useState } from "react";

import {
  AircraftTrail,
  AirspaceAvoidanceLayer,
  DayNightTerminator,
  WindowViewGuide,
  EtopsLayer,
  FlightAirport,
  FlightChaseCamera,
  FlightAltitudeProfile,
  FlightAltitudeProfileMarkers,
  FlightFlow,
  FlightMultiRoute,
  FlightNetwork,
  FlightRange,
  FlightRoute,
  FlightRouteLabel,
  FlightRoutes,
  FlightTimeZoneCrossings,
  FlightTimeZoneStrip,
  FlightTracker,
  JetStreamLayer,
  NightLightsLayer,
  type AirspaceZoneId,
  type AltitudeUnit,
  type FlightAltitudeProfileResult,
} from "@/registry/flight";
import type { FlightChaseCameraMode } from "@/registry/flight";
import { SatelliteOrbit, SatelliteOrbits } from "@/registry/satellite-orbit";
import {
  buildSatelliteOrbitProps,
  buildSatelliteOrbitSnippet,
  type SatelliteOrbitPlayground,
} from "@/components/satellite/satellite-orbit-playground-controls";

export type AirportPlayground = {
  showLabel: boolean;
  labelPosition: "top" | "bottom";
};

/** Shared shape for FlightRoute, FlightRoutes, and FlightMultiRoute playgrounds */
export type FlightRouteLikePlayground = {
  color?: string;
  showAirports: boolean;
  showLabel: boolean;
  hoverEffect: boolean;
  animate: boolean;
  tripType: "one-way" | "round-trip";
  lineStyle: "solid" | "dash" | "dot";
};

export type FlightTrackerPlayground = {
  progress: number;
  completedColor: string;
  remainingColor: string;
  width: number;
  showAirports: boolean;
  showLabel: boolean;
  altitude: number;
  speed: number;
  showInfo: boolean;
  iconSize: number;
  npoints: number;
};

export type FlightRouteLabelPlayground = {
  label: string;
  mode: "route" | "aircraft";
  position: number;
  rotate: boolean;
  offset: [number, number];
  size: "sm" | "md" | "lg";
  labelPosition: "top" | "right" | "bottom" | "left";
  animate: boolean;
  duration: number;
  loop: boolean;
  iconSize: number;
  npoints: number;
};

export type FlightNetworkPlayground = {
  color: string;
  highlightColor: string;
  minRouteWidth: number;
  maxRouteWidth: number;
  minNodeSize: number;
  maxNodeSize: number;
  showLabels: boolean;
  selectedAirport: string | null;
  npoints: number;
};

export type FlightRangePlayground = {
  outlineWidth: number;
  showOrigin: boolean;
  showLabel: boolean;
  steps: number;
};

export type DayNightTerminatorPlayground = {
  /** Hour of the day in UTC on the docs' reference date */
  utcHour: number;
  opacity: number;
  twilight: boolean;
  showLine: boolean;
  showSun: boolean;
};

export type NightLightsLayerPlayground = {
  /** Hour of the day in UTC on the docs' reference date */
  utcHour: number;
  color: string;
  opacity: number;
  threshold: number;
  twilight: boolean;
};

export type JetStreamLayerPlayground = {
  showSpeed: boolean;
  speedOpacity: number;
  showStreamlines: boolean;
  streamlineOpacity: number;
  particleCount: number;
  windsAloft: boolean;
};

/** North Pacific, 100°E to 110°W: the winter jet off Japan and the TPE–SFO route. */
export const JET_STREAM_DOCS_BOUNDS: [number, number, number, number] = [
  100, 0, 250, 65,
];

/** Reference date for the docs playground: near the December solstice. */
export const DAY_NIGHT_DOCS_DATE = "2026-12-17";

export function dayNightDocsTime(utcHour: number) {
  const hours = Math.floor(utcHour);
  const minutes = Math.round((utcHour - hours) * 60);
  return `${DAY_NIGHT_DOCS_DATE}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00Z`;
}

export type WindowViewGuidePlayground = {
  /** Departure hour in UTC on the docs' reference date */
  utcHour: number;
  maxLandmarkDistanceKm: number;
  aurora: boolean;
  showLabels: boolean;
  showSightLines: boolean;
  panel: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "none";
};

export const WINDOW_VIEW_DOCS_ROUTE = {
  from: "SFO",
  to: "LHR",
  durationMinutes: 630,
} as const;

export function windowViewDocsDeparture(utcHour: number) {
  return `2026-12-18T${String(utcHour).padStart(2, "0")}:00:00Z`;
}

/** Docs playground routes, each with a globe centre that keeps it in view. */
export const ETOPS_DOCS_ROUTES: Record<
  "TPE → SFO" | "TPE → LHR" | "SYD → SCL" | "none",
  { route: { from: string; to: string } | null; center: [number, number] }
> = {
  "TPE → SFO": { route: { from: "TPE", to: "SFO" }, center: [-170, 42] },
  "TPE → LHR": { route: { from: "TPE", to: "LHR" }, center: [70, 50] },
  "SYD → SCL": { route: { from: "SYD", to: "SCL" }, center: [-150, -45] },
  none: { route: null, center: [-170, 42] },
};

export type EtopsLayerPlayground = {
  route: keyof typeof ETOPS_DOCS_ROUTES;
  etopsMinutes: number;
  speedKnots: number;
  circles: "all" | "route" | "none";
  fillOpacity: number;
  showAlternates: boolean;
  showLabels: boolean;
  interactive: boolean;
};

/** Docs playground routes, each with a globe centre and zoom that frame the detour. */
export const AIRSPACE_DOCS_ROUTES: Record<
  "TPE → LHR" | "HND → LHR" | "HEL → NRT" | "ICN → FRA",
  { from: string; to: string; center: [number, number]; zoom: number }
> = {
  "TPE → LHR": { from: "TPE", to: "LHR", center: [62, 44], zoom: 1.55 },
  "HND → LHR": { from: "HND", to: "LHR", center: [72, 50], zoom: 1.45 },
  "HEL → NRT": { from: "HEL", to: "NRT", center: [110, 68], zoom: 1.05 },
  "ICN → FRA": { from: "ICN", to: "FRA", center: [68, 46], zoom: 1.5 },
};

/** Zone sets the docs playground offers for `zones`. */
export const AIRSPACE_DOCS_ZONE_SETS: Record<string, readonly string[]> = {
  "russia, ukraine, belarus": ["russia", "ukraine", "belarus"],
  "+ north-korea": ["russia", "ukraine", "belarus", "north-korea"],
  "+ iran": ["russia", "ukraine", "belarus", "iran"],
  "russia only": ["russia"],
  none: [],
};

export type AirspaceAvoidanceLayerPlayground = {
  route: keyof typeof AIRSPACE_DOCS_ROUTES;
  zoneSet: keyof typeof AIRSPACE_DOCS_ZONE_SETS;
  marginKm: number;
  zoneOpacity: number;
  showGreatCircle: boolean;
  showZoneLabels: boolean;
  showWaypoints: boolean;
  showSummary: boolean;
};

export type AircraftTrailPlayground = {
  color: string;
  altitudePalette: "none" | "aviation" | "warm";
  width: number;
  startOpacity: number;
  endOpacity: number;
  showGlow: boolean;
  showAircraft: boolean;
  iconSize: number;
};

export type FlightFlowPlayground = {
  color: string;
  showRoutes: boolean;
  routeColor: string;
  routeOpacity: number;
  routeWidth: number;
  animate: boolean;
  aircraftCount: number;
  aircraftSize: number;
  duration: number;
  npoints: number;
};

const NETWORK_ROUTES = [
  { from: "TPE", to: "HND", value: 18 },
  { from: "TPE", to: "SIN", value: 11 },
  { from: "TPE", to: "BKK", value: 8 },
  { from: "TPE", to: "HKG", value: 14 },
] as const;

const TRAIL_POSITIONS = [
  { longitude: 139.78, latitude: 35.55, altitude: 200 },
  { longitude: 138.7, latitude: 34.72, altitude: 7200 },
  { longitude: 137.2, latitude: 33.85, altitude: 14800 },
  { longitude: 135.4, latitude: 32.95, altitude: 23600 },
  { longitude: 133.5, latitude: 32.08, altitude: 31800 },
  { longitude: 131.5, latitude: 31.2, altitude: 37000 },
  { longitude: 129.5, latitude: 30.25, altitude: 39000 },
  { longitude: 128.6, latitude: 29.55, altitude: 38500 },
  { longitude: 127.95, latitude: 28.85, altitude: 35000 },
  { longitude: 127.45, latitude: 28.15, altitude: 31000 },
  { longitude: 126.9, latitude: 27.45, altitude: 27000 },
] as const;

const TRAIL_ALTITUDE_COLOR_PALETTES = {
  aviation: [
    { altitude: 0, color: "#22c55e" },
    { altitude: 10000, color: "#06b6d4" },
    { altitude: 24000, color: "#2563eb" },
    { altitude: 39000, color: "#7c3aed" },
  ],
  warm: [
    { altitude: 0, color: "#22c55e" },
    { altitude: 18000, color: "#f59e0b" },
    { altitude: 39000, color: "#ef4444" },
  ],
} as const;

function resolveTrailAltitudeColorStops(
  palette: AircraftTrailPlayground["altitudePalette"],
) {
  return palette === "none"
    ? undefined
    : TRAIL_ALTITUDE_COLOR_PALETTES[palette];
}

const FLOW_ROUTES = [
  { from: "HND", to: "TPE", value: 14 },
  { from: "ICN", to: "TPE", value: 8 },
  { from: "HKG", to: "TPE", value: 11 },
  { from: "BKK", to: "TPE", value: 7 },
  { from: "MNL", to: "TPE", value: 6 },
] as const;

function buildRouteLikeSnippetLines(
  route: FlightRouteLikePlayground,
  animateLiteral: string,
) {
  return [
    route.color ? `    color="${route.color}"` : null,
    `    showAirports={${route.showAirports}}`,
    `    showLabel={${route.showLabel}}`,
    `    hoverEffect={${route.hoverEffect}}`,
    `    tripType="${route.tripType}"`,
    `    lineStyle="${route.lineStyle}"`,
    `    animate={${animateLiteral}}`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

function withSnippetImports(
  componentNames: readonly string[],
  componentPath: "@/components/ui/flight" | "@/components/ui/satellite-orbit",
  snippet: string,
) {
  return `import { Map } from "@/components/ui/map";
import { ${componentNames.join(", ")} } from "${componentPath}";

${snippet}`;
}

export type FlightTimeZonesPlayground = {
  /** "TPE → LAX" */
  route: string;
  /** Local departure time at the origin, "23:40" */
  departure: string;
  showDateLine: boolean;
  showZones: boolean;
  hour12: boolean;
};

/** Illustrative schedules for the time zone playground. */
export const TIME_ZONE_DOCS_FLIGHTS: Record<
  string,
  { from: string; to: string; durationMinutes: number }
> = {
  "TPE \u2192 LAX": { from: "TPE", to: "LAX", durationMinutes: 690 },
  "LAX \u2192 TPE": { from: "LAX", to: "TPE", durationMinutes: 855 },
  "LHR \u2192 SIN": { from: "LHR", to: "SIN", durationMinutes: 770 },
  "JFK \u2192 LHR": { from: "JFK", to: "LHR", durationMinutes: 415 },
  "SYD \u2192 SCL": { from: "SYD", to: "SCL", durationMinutes: 745 },
};

/** Reference date for the time zone playground. */
export const TIME_ZONE_DOCS_DATE = "2026-12-17";

function timeZoneDocsFlight(play: FlightTimeZonesPlayground) {
  const flight =
    TIME_ZONE_DOCS_FLIGHTS[play.route] ??
    TIME_ZONE_DOCS_FLIGHTS["TPE \u2192 LAX"];
  return { ...flight, departure: `${TIME_ZONE_DOCS_DATE}T${play.departure}` };
}

export type FlightAltitudeProfilePlayground = {
  /** "KTM → PEK" */
  route: string;
  cruiseAltitudeFt: number;
  units: AltitudeUnit;
  terrain: boolean;
};

/** Routes for the altitude profile playground, picked for their terrain. */
export const ALTITUDE_DOCS_ROUTES: Record<
  string,
  {
    from: string;
    to: string;
    durationMinutes: number;
    center: [number, number];
  }
> = {
  "KTM \u2192 PEK": {
    from: "KTM",
    to: "PEK",
    durationMinutes: 330,
    center: [101, 29],
  },
  "DEL \u2192 LHR": {
    from: "DEL",
    to: "LHR",
    durationMinutes: 560,
    center: [38, 42],
  },
  "SFO \u2192 DEN": {
    from: "SFO",
    to: "DEN",
    durationMinutes: 150,
    center: [-114, 33],
  },
  "LIM \u2192 LPB": {
    from: "LIM",
    to: "LPB",
    durationMinutes: 115,
    center: [-73, -18],
  },
};

function altitudeDocsRoute(play: FlightAltitudeProfilePlayground) {
  return (
    ALTITUDE_DOCS_ROUTES[play.route] ?? ALTITUDE_DOCS_ROUTES["KTM \u2192 PEK"]
  );
}

/** Profile strip over the map, with the map marker following the pointer. */
function AltitudeProfilePreview({
  play,
}: {
  play: FlightAltitudeProfilePlayground;
}) {
  const route = altitudeDocsRoute(play);
  const [progress, setProgress] = useState(0.42);
  const [profile, setProfile] = useState<FlightAltitudeProfileResult | null>(
    null,
  );
  return (
    <>
      <FlightRoute
        key={`${route.from}-${route.to}`}
        from={route.from}
        to={route.to}
        showAirports
        showLabel
        hoverEffect={false}
        animate={{ progress }}
      />
      <FlightAltitudeProfileMarkers
        from={route.from}
        to={route.to}
        profile={profile}
        progress={progress}
        units={play.units}
      />
      <div className="pointer-events-none absolute inset-x-2 bottom-2 sm:inset-x-3 sm:bottom-3">
        <FlightAltitudeProfile
          from={route.from}
          to={route.to}
          durationMinutes={route.durationMinutes}
          cruiseAltitudeFt={play.cruiseAltitudeFt}
          units={play.units}
          terrain={play.terrain ? "open-meteo" : false}
          progress={progress}
          onProgressChange={setProgress}
          onProfileChange={setProfile}
          compact
          height={72}
          className="pointer-events-auto border-black/10 bg-white/95 p-2.5 backdrop-blur sm:p-3"
        />
      </div>
    </>
  );
}

export type FlightChaseCameraPlayground = {
  /** "TPE → SFO" */
  route: string;
  mode: FlightChaseCameraMode;
  orbitSpeed: number;
  smoothing: number;
  showControls: boolean;
};

/** Routes for the chase camera playground. */
export const CHASE_CAMERA_DOCS_ROUTES: Record<
  string,
  { from: string; to: string }
> = {
  "TPE \u2192 SFO": { from: "TPE", to: "SFO" },
  "LHR \u2192 JFK": { from: "LHR", to: "JFK" },
  "SYD \u2192 SCL": { from: "SYD", to: "SCL" },
};

function chaseCameraDocsRoute(play: FlightChaseCameraPlayground) {
  return (
    CHASE_CAMERA_DOCS_ROUTES[play.route] ??
    CHASE_CAMERA_DOCS_ROUTES["TPE \u2192 SFO"]
  );
}

/**
 * Owns the replay clock so a playing flight re-renders only this preview,
 * not the docs section (whose map would otherwise reapply its viewport).
 */
function ChaseCameraPreview({
  play,
  allowMotion,
  onModeChange,
}: {
  play: FlightChaseCameraPlayground;
  allowMotion: boolean;
  onModeChange?: (mode: FlightChaseCameraMode) => void;
}) {
  const { from, to } = chaseCameraDocsRoute(play);
  const [progress, setProgress] = useState(0.06);

  useEffect(() => {
    if (!allowMotion) return;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + dt / 80)));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [allowMotion]);

  return (
    <>
      <FlightTracker
        key={`${from}-${to}`}
        from={from}
        to={to}
        progress={progress}
        showLabel={false}
        showInfo={false}
      />
      <FlightChaseCamera
        from={from}
        to={to}
        progress={progress}
        mode={play.mode}
        onModeChange={onModeChange}
        orbitSpeed={play.orbitSpeed}
        smoothing={play.smoothing}
        showControls={play.showControls}
      />
    </>
  );
}

export type ComponentPreviewArgs =
  | { id: "flight-airport"; airport: AirportPlayground }
  | { id: "flight-route"; route: FlightRouteLikePlayground }
  | { id: "flight-routes"; routes: FlightRouteLikePlayground }
  | { id: "flight-multi-route"; multiRoute: FlightRouteLikePlayground }
  | { id: "flight-tracker"; tracker: FlightTrackerPlayground }
  | { id: "flight-route-label"; routeLabel: FlightRouteLabelPlayground }
  | { id: "flight-network"; network: FlightNetworkPlayground }
  | { id: "flight-range"; range: FlightRangePlayground }
  | { id: "day-night-terminator"; dayNight: DayNightTerminatorPlayground }
  | { id: "jet-stream-layer"; jetStream: JetStreamLayerPlayground }
  | { id: "night-lights-layer"; nightLights: NightLightsLayerPlayground }
  | { id: "window-view-guide"; windowView: WindowViewGuidePlayground }
  | { id: "etops-layer"; etops: EtopsLayerPlayground }
  | {
      id: "flight-chase-camera";
      chaseCamera: FlightChaseCameraPlayground;
      /** Keeps the playground in step with the mode buttons on the map. */
      onModeChange?: (mode: FlightChaseCameraMode) => void;
    }
  | {
      id: "airspace-avoidance-layer";
      airspace: AirspaceAvoidanceLayerPlayground;
    }
  | { id: "aircraft-trail"; trail: AircraftTrailPlayground }
  | { id: "flight-flow"; flow: FlightFlowPlayground }
  | { id: "flight-time-zones"; timeZones: FlightTimeZonesPlayground }
  | { id: "flight-altitude-profile"; altitude: FlightAltitudeProfilePlayground }
  | { id: "satellite-orbit"; satellite: SatelliteOrbitPlayground }
  | { id: "satellite-orbits"; satellites: SatelliteOrbitPlayground };

export function renderComponentPreview(
  args: ComponentPreviewArgs,
  allowMotion = true,
) {
  switch (args.id) {
    case "flight-chase-camera":
      return (
        <ChaseCameraPreview
          play={args.chaseCamera}
          allowMotion={allowMotion}
          onModeChange={args.onModeChange}
        />
      );
    case "flight-altitude-profile":
      return <AltitudeProfilePreview play={args.altitude} />;
    case "flight-time-zones": {
      const flight = timeZoneDocsFlight(args.timeZones);
      return (
        <>
          <FlightTimeZoneCrossings
            from={flight.from}
            to={flight.to}
            durationMinutes={flight.durationMinutes}
            showDateLine={args.timeZones.showDateLine}
            showZones={args.timeZones.showZones}
          />
          <FlightRoute
            key={`${flight.from}-${flight.to}`}
            from={flight.from}
            to={flight.to}
            showAirports
            showLabel
          />
          <div className="pointer-events-none absolute inset-x-2 bottom-2 sm:inset-x-3 sm:bottom-3">
            <FlightTimeZoneStrip
              from={flight.from}
              to={flight.to}
              departure={flight.departure}
              durationMinutes={flight.durationMinutes}
              hour12={args.timeZones.hour12}
              showTips={false}
              className="pointer-events-auto border-black/10 bg-white/95 backdrop-blur"
            />
          </div>
        </>
      );
    }
    case "flight-airport":
      return (
        <>
          <FlightAirport
            code="TPE"
            showLabel={args.airport.showLabel}
            labelPosition={args.airport.labelPosition}
          />
          <FlightAirport
            code="HND"
            showLabel={args.airport.showLabel}
            labelPosition={args.airport.labelPosition}
          />
          <FlightAirport
            code="ICN"
            showLabel={args.airport.showLabel}
            labelPosition={args.airport.labelPosition}
          />
        </>
      );
    case "flight-route":
      return (
        <FlightRoute
          from="TPE"
          to="HND"
          color={args.route.color}
          showAirports={args.route.showAirports}
          showLabel={args.route.showLabel}
          hoverEffect={args.route.hoverEffect}
          tripType={args.route.tripType}
          animate={
            allowMotion && args.route.animate ? { duration: 5000 } : false
          }
          lineStyle={args.route.lineStyle}
        />
      );
    case "flight-routes":
      return (
        <FlightRoutes
          routes={[
            { from: "TPE", to: "HND" },
            { from: "TPE", to: "SIN" },
            { from: "TPE", to: "BKK" },
          ]}
          color={args.routes.color}
          showAirports={args.routes.showAirports}
          showLabel={args.routes.showLabel}
          hoverEffect={args.routes.hoverEffect}
          tripType={args.routes.tripType}
          animate={
            allowMotion && args.routes.animate ? { duration: 7000 } : false
          }
          lineStyle={args.routes.lineStyle}
        />
      );
    case "flight-multi-route":
      return (
        <FlightMultiRoute
          waypoints={["TPE", "DXB", "ZRH", "JFK"]}
          color={args.multiRoute.color}
          showAirports={args.multiRoute.showAirports}
          showLabel={args.multiRoute.showLabel}
          hoverEffect={args.multiRoute.hoverEffect}
          tripType={args.multiRoute.tripType}
          animate={
            allowMotion && args.multiRoute.animate ? { duration: 9000 } : false
          }
          lineStyle={args.multiRoute.lineStyle}
        />
      );
    case "flight-tracker":
      return (
        <FlightTracker
          from="TPE"
          to="LHR"
          progress={args.tracker.progress}
          completedColor={args.tracker.completedColor}
          remainingColor={args.tracker.remainingColor}
          width={args.tracker.width}
          showAirports={args.tracker.showAirports}
          showLabel={args.tracker.showLabel}
          altitude={args.tracker.altitude}
          speed={args.tracker.speed}
          showInfo={args.tracker.showInfo}
          iconSize={args.tracker.iconSize}
          npoints={args.tracker.npoints}
        >
          <span className="flex items-center gap-2">
            <span>CI 081</span>
            <span className="text-emerald-600">En route</span>
          </span>
        </FlightTracker>
      );
    case "flight-route-label":
      return (
        <>
          <FlightRoute from="TPE" to="HND" showAirports />
          <FlightRouteLabel
            from="TPE"
            to="HND"
            mode={args.routeLabel.mode}
            position={args.routeLabel.position}
            rotate={args.routeLabel.rotate}
            offset={args.routeLabel.offset}
            size={args.routeLabel.size}
            labelPosition={args.routeLabel.labelPosition}
            animate={
              allowMotion &&
              args.routeLabel.mode === "aircraft" &&
              args.routeLabel.animate
                ? {
                    duration: args.routeLabel.duration,
                    loop: args.routeLabel.loop,
                  }
                : false
            }
            iconSize={args.routeLabel.iconSize}
            npoints={args.routeLabel.npoints}
          >
            {args.routeLabel.label}
          </FlightRouteLabel>
        </>
      );
    case "flight-network":
      return (
        <FlightNetwork
          routes={NETWORK_ROUTES}
          color={args.network.color}
          highlightColor={args.network.highlightColor}
          minRouteWidth={args.network.minRouteWidth}
          maxRouteWidth={args.network.maxRouteWidth}
          minNodeSize={args.network.minNodeSize}
          maxNodeSize={args.network.maxNodeSize}
          showLabels={args.network.showLabels}
          selectedAirport={args.network.selectedAirport}
          npoints={args.network.npoints}
        />
      );
    case "flight-range":
      return (
        <FlightRange
          origin="TPE"
          ranges={[
            { distance: 800, color: "#bfdbfe", opacity: 0.08 },
            { distance: 1800, color: "#60a5fa", opacity: 0.055 },
            { distance: 3200, color: "#2563eb", opacity: 0.035 },
          ]}
          outlineWidth={args.range.outlineWidth}
          showOrigin={args.range.showOrigin}
          showLabel={args.range.showLabel}
          steps={args.range.steps}
        />
      );
    case "day-night-terminator":
      return (
        <DayNightTerminator
          time={dayNightDocsTime(args.dayNight.utcHour)}
          opacity={args.dayNight.opacity}
          twilight={args.dayNight.twilight}
          showLine={args.dayNight.showLine}
          showSun={args.dayNight.showSun}
        />
      );
    case "night-lights-layer": {
      const time = dayNightDocsTime(args.nightLights.utcHour);
      return (
        <>
          <DayNightTerminator time={time} opacity={0.6} showSun={false} />
          <NightLightsLayer
            time={time}
            color={args.nightLights.color}
            opacity={args.nightLights.opacity}
            threshold={args.nightLights.threshold}
            twilight={args.nightLights.twilight}
          />
        </>
      );
    }
    case "jet-stream-layer":
      return (
        <>
          <JetStreamLayer
            bounds={JET_STREAM_DOCS_BOUNDS}
            showSpeed={args.jetStream.showSpeed}
            speedOpacity={args.jetStream.speedOpacity}
            showStreamlines={args.jetStream.showStreamlines}
            streamlineOpacity={args.jetStream.streamlineOpacity}
            particleCount={args.jetStream.particleCount}
            animate={allowMotion}
          />
          <FlightRoute
            from="TPE"
            to="SFO"
            tripType="round-trip"
            showAirports
            showLabel
            windsAloft={args.jetStream.windsAloft}
          />
        </>
      );
    case "window-view-guide":
      return (
        <>
          <FlightRoute
            from={WINDOW_VIEW_DOCS_ROUTE.from}
            to={WINDOW_VIEW_DOCS_ROUTE.to}
            showAirports
            showLabel
            hoverEffect={false}
          />
          <WindowViewGuide
            from={WINDOW_VIEW_DOCS_ROUTE.from}
            to={WINDOW_VIEW_DOCS_ROUTE.to}
            departure={windowViewDocsDeparture(args.windowView.utcHour)}
            durationMinutes={WINDOW_VIEW_DOCS_ROUTE.durationMinutes}
            maxLandmarkDistanceKm={args.windowView.maxLandmarkDistanceKm}
            aurora={args.windowView.aurora}
            showLabels={args.windowView.showLabels}
            showSightLines={args.windowView.showSightLines}
            panel={
              args.windowView.panel === "none" ? false : args.windowView.panel
            }
            compactPanel
          />
        </>
      );
    case "etops-layer": {
      const { route } = ETOPS_DOCS_ROUTES[args.etops.route];
      return (
        <EtopsLayer
          from={route?.from}
          to={route?.to}
          etopsMinutes={args.etops.etopsMinutes}
          speedKnots={args.etops.speedKnots}
          circles={args.etops.circles}
          fillOpacity={args.etops.fillOpacity}
          showAlternates={args.etops.showAlternates}
          showLabels={args.etops.showLabels}
          interactive={args.etops.interactive}
        />
      );
    }
    case "airspace-avoidance-layer": {
      const route = AIRSPACE_DOCS_ROUTES[args.airspace.route];
      return (
        <>
          <AirspaceAvoidanceLayer
            from={route.from}
            to={route.to}
            zones={
              AIRSPACE_DOCS_ZONE_SETS[args.airspace.zoneSet] as AirspaceZoneId[]
            }
            marginKm={args.airspace.marginKm}
            zoneOpacity={args.airspace.zoneOpacity}
            showGreatCircle={args.airspace.showGreatCircle}
            showZoneLabels={args.airspace.showZoneLabels}
            showWaypoints={args.airspace.showWaypoints}
            showSummary={args.airspace.showSummary}
          />
          <FlightAirport code={route.from} />
          <FlightAirport code={route.to} />
        </>
      );
    }
    case "aircraft-trail":
      return (
        <AircraftTrail
          positions={TRAIL_POSITIONS}
          color={args.trail.color}
          altitudeColorStops={resolveTrailAltitudeColorStops(
            args.trail.altitudePalette,
          )}
          width={args.trail.width}
          startOpacity={args.trail.startOpacity}
          endOpacity={args.trail.endOpacity}
          showGlow={args.trail.showGlow}
          showAircraft={args.trail.showAircraft}
          iconSize={args.trail.iconSize}
        />
      );
    case "flight-flow":
      return (
        <FlightFlow
          routes={FLOW_ROUTES}
          color={args.flow.color}
          showRoutes={args.flow.showRoutes}
          routeColor={args.flow.routeColor}
          routeOpacity={args.flow.routeOpacity}
          routeWidth={args.flow.routeWidth}
          animate={allowMotion && args.flow.animate}
          aircraftCount={args.flow.aircraftCount}
          aircraftSize={args.flow.aircraftSize}
          duration={args.flow.duration}
          npoints={args.flow.npoints}
        />
      );
    case "satellite-orbit":
      return (
        <SatelliteOrbit
          {...buildSatelliteOrbitProps({
            ...args.satellite,
            animate: allowMotion && args.satellite.animate,
          })}
        />
      );
    case "satellite-orbits": {
      const sharedProps = buildSatelliteOrbitProps({
        ...args.satellites,
        animate: allowMotion && args.satellites.animate,
      });

      return (
        <SatelliteOrbits
          orbits={[
            {
              inclination: 51.6,
              ascendingNode: -28,
              name: "ISS",
              orbitColor: "#213448",
              groundTrackColor: "#213448",
            },
            {
              inclination: 97.4,
              ascendingNode: 38,
              name: "NOAA-20",
              orbitColor: "#547792",
              groundTrackColor: "#547792",
            },
            {
              inclination: 53,
              ascendingNode: -120,
              name: "Starlink",
              orbitColor: "#94B4C1",
              groundTrackColor: "#94B4C1",
            },
          ]}
          duration={
            sharedProps.animate && sharedProps.animate !== true
              ? sharedProps.animate.duration
              : undefined
          }
          altitudePx={sharedProps.altitudePx}
          satelliteConnectorColor={sharedProps.satelliteConnectorColor}
          satelliteIconSvg={sharedProps.satelliteIconSvg}
          showGlow={sharedProps.showGlow}
          showConnector={sharedProps.showConnector}
          connectorLineStyle={sharedProps.connectorLineStyle}
          animate={sharedProps.animate}
          showLabel={sharedProps.showLabel}
          labelPosition={sharedProps.labelPosition}
          satelliteIconRotationOffset={sharedProps.satelliteIconRotationOffset}
        />
      );
    }
  }
}

export function buildSnippet(args: ComponentPreviewArgs): string {
  switch (args.id) {
    case "flight-chase-camera": {
      const { from, to } = chaseCameraDocsRoute(args.chaseCamera);
      const { mode, orbitSpeed, smoothing, showControls } = args.chaseCamera;
      return withSnippetImports(
        ["FlightChaseCamera", "FlightTracker"],
        "@/components/ui/flight",
        `<Map projection={{ type: "globe" }}>
  <FlightTracker from="${from}" to="${to}" progress={progress} />
  <FlightChaseCamera
    from="${from}"
    to="${to}"
    progress={progress}
    defaultMode="${mode}"
    orbitSpeed={${orbitSpeed}}
    smoothing={${smoothing}}
    showControls={${showControls}}
  />
</Map>`,
      );
    }
    case "flight-altitude-profile": {
      const route = altitudeDocsRoute(args.altitude);
      const { cruiseAltitudeFt, units, terrain } = args.altitude;
      const center = route.center.join(", ");
      return `import { useState } from "react";
${withSnippetImports(
  [
    "FlightAltitudeProfile",
    "FlightAltitudeProfileMarkers",
    "FlightRoute",
    "type FlightAltitudeProfileResult",
  ],
  "@/components/ui/flight",
  `const [progress, setProgress] = useState(0.4);
const [profile, setProfile] = useState<FlightAltitudeProfileResult | null>(null);

<>
  <Map center={[${center}]} zoom={2.6}>
    <FlightRoute from="${route.from}" to="${route.to}" showAirports showLabel animate={{ progress }} />
    <FlightAltitudeProfileMarkers
      from="${route.from}"
      to="${route.to}"
      profile={profile}
      progress={progress}${
        units === "m"
          ? `
      units="m"`
          : ""
      }
    />
  </Map>

  <FlightAltitudeProfile
    from="${route.from}"
    to="${route.to}"
    durationMinutes={${route.durationMinutes}}
    cruiseAltitudeFt={${cruiseAltitudeFt}}${
      terrain
        ? ""
        : `
    terrain={false}`
    }${
      units === "m"
        ? `
    units="m"`
        : ""
    }
    progress={progress}
    onProgressChange={setProgress}
    onProfileChange={setProfile}
  />
</>`,
)}`;
    }
    case "flight-time-zones": {
      const flight = timeZoneDocsFlight(args.timeZones);
      const { showDateLine, showZones, hour12 } = args.timeZones;
      return withSnippetImports(
        ["FlightRoute", "FlightTimeZoneCrossings", "FlightTimeZoneStrip"],
        "@/components/ui/flight",
        `<>
  <Map center={[180, 38]} zoom={1.3} renderWorldCopies>
    <FlightTimeZoneCrossings
      from="${flight.from}"
      to="${flight.to}"
      durationMinutes={${flight.durationMinutes}}
      showDateLine={${showDateLine}}
      showZones={${showZones}}
    />
    <FlightRoute from="${flight.from}" to="${flight.to}" showAirports showLabel />
  </Map>

  <FlightTimeZoneStrip
    from="${flight.from}"
    to="${flight.to}"
    departure="${flight.departure}" // local time at ${flight.from}
    durationMinutes={${flight.durationMinutes}}
    hour12={${hour12}}
  />
</>`,
      );
    }
    case "flight-airport": {
      const { airport } = args;
      return withSnippetImports(
        ["FlightAirport"],
        "@/components/ui/flight",
        `<Map center={[128, 29]} zoom={2.35}>
  <FlightAirport code="TPE" showLabel={${airport.showLabel}} labelPosition="${airport.labelPosition}" />
  <FlightAirport code="HND" showLabel={${airport.showLabel}} labelPosition="${airport.labelPosition}" />
  <FlightAirport code="ICN" showLabel={${airport.showLabel}} labelPosition="${airport.labelPosition}" />
</Map>`,
      );
    }
    case "flight-route": {
      const { route } = args;
      return withSnippetImports(
        ["FlightRoute"],
        "@/components/ui/flight",
        `<Map center={[122, 26]} zoom={2.15}>
  <FlightRoute
    from="TPE"
    to="HND"
${buildRouteLikeSnippetLines(route, route.animate ? "{ duration: 5000 }" : "false")}
  />
</Map>`,
      );
    }
    case "flight-routes": {
      const { routes } = args;
      return withSnippetImports(
        ["FlightRoutes"],
        "@/components/ui/flight",
        `<Map center={[118, 18]} zoom={2.05}>
  <FlightRoutes
    routes={[
      { from: "TPE", to: "HND" },
      { from: "TPE", to: "SIN" },
      { from: "TPE", to: "BKK" },
    ]}
${buildRouteLikeSnippetLines(routes, routes.animate ? "{ duration: 7000 }" : "false")}
  />
</Map>`,
      );
    }
    case "flight-multi-route": {
      const { multiRoute } = args;
      return withSnippetImports(
        ["FlightMultiRoute"],
        "@/components/ui/flight",
        `<Map center={[28, 28]} zoom={1.2}>
  <FlightMultiRoute
    waypoints={["TPE", "DXB", "ZRH", "JFK"]}
${buildRouteLikeSnippetLines(
  multiRoute,
  multiRoute.animate ? "{ duration: 9000 }" : "false",
)}
  />
</Map>`,
      );
    }
    case "flight-tracker": {
      const { tracker } = args;
      return withSnippetImports(
        ["FlightTracker"],
        "@/components/ui/flight",
        `<Map center={[66, 38]} zoom={1.2}>
  <FlightTracker
    from="TPE"
    to="LHR"
    progress={${tracker.progress}}
    completedColor="${tracker.completedColor}"
    remainingColor="${tracker.remainingColor}"
    width={${tracker.width}}
    showAirports={${tracker.showAirports}}
    showLabel={${tracker.showLabel}}
    altitude={${tracker.altitude}}
    speed={${tracker.speed}}
    showInfo={${tracker.showInfo}}
    iconSize={${tracker.iconSize}}
    npoints={${tracker.npoints}}
  >
    <span className="flex items-center gap-2">
      <span>CI 081</span>
      <span className="text-emerald-600">En route</span>
    </span>
  </FlightTracker>
</Map>`,
      );
    }
    case "flight-route-label": {
      const { routeLabel } = args;
      const aircraftProps =
        routeLabel.mode === "aircraft"
          ? `    labelPosition="${routeLabel.labelPosition}"
    animate={${
      routeLabel.animate
        ? `{ duration: ${routeLabel.duration}, loop: ${routeLabel.loop} }`
        : "false"
    }}
    iconSize={${routeLabel.iconSize}}`
          : `    rotate={${routeLabel.rotate}}`;
      return withSnippetImports(
        ["FlightRoute", "FlightRouteLabel"],
        "@/components/ui/flight",
        `<Map center={[122, 26]} zoom={2.15}>
  <FlightRoute from="TPE" to="HND" showAirports />
  <FlightRouteLabel
    from="TPE"
    to="HND"
    mode="${routeLabel.mode}"
    position={${routeLabel.position}}
    offset={[${routeLabel.offset[0]}, ${routeLabel.offset[1]}]}
    size="${routeLabel.size}"
${aircraftProps}
    npoints={${routeLabel.npoints}}
  >
    {${JSON.stringify(routeLabel.label)}}
  </FlightRouteLabel>
</Map>`,
      );
    }
    case "flight-network": {
      const { network } = args;
      const selectedAirport = network.selectedAirport
        ? JSON.stringify(network.selectedAirport)
        : "{null}";
      return withSnippetImports(
        ["FlightNetwork"],
        "@/components/ui/flight",
        `<Map center={[121, 23]} zoom={1.9}>
  <FlightNetwork
    routes={[
      { from: "TPE", to: "HND", value: 18 },
      { from: "TPE", to: "SIN", value: 11 },
      { from: "TPE", to: "BKK", value: 8 },
      { from: "TPE", to: "HKG", value: 14 },
    ]}
    color="${network.color}"
    highlightColor="${network.highlightColor}"
    minRouteWidth={${network.minRouteWidth}}
    maxRouteWidth={${network.maxRouteWidth}}
    minNodeSize={${network.minNodeSize}}
    maxNodeSize={${network.maxNodeSize}}
    showLabels={${network.showLabels}}
    selectedAirport=${selectedAirport}
    npoints={${network.npoints}}
  />
</Map>`,
      );
    }
    case "flight-range": {
      const { range } = args;
      return withSnippetImports(
        ["FlightRange"],
        "@/components/ui/flight",
        `<Map projection={{ type: "globe" }} center={[121, 24]} zoom={1.9}>
  <FlightRange
    origin="TPE"
    ranges={[
      { distance: 800, color: "#bfdbfe", opacity: 0.08 },
      { distance: 1800, color: "#60a5fa", opacity: 0.055 },
      { distance: 3200, color: "#2563eb", opacity: 0.035 },
    ]}
    outlineWidth={${range.outlineWidth}}
    showOrigin={${range.showOrigin}}
    showLabel={${range.showLabel}}
    steps={${range.steps}}
  />
</Map>`,
      );
    }
    case "day-night-terminator": {
      const { dayNight } = args;
      return withSnippetImports(
        ["DayNightTerminator"],
        "@/components/ui/flight",
        `<Map center={[20, 20]} zoom={1.2}>
  <DayNightTerminator
    time="${dayNightDocsTime(dayNight.utcHour)}"
    opacity={${dayNight.opacity}}
    twilight={${dayNight.twilight}}
    showLine={${dayNight.showLine}}
    showSun={${dayNight.showSun}}
  />
</Map>`,
      );
    }
    case "night-lights-layer": {
      const { nightLights } = args;
      const time = dayNightDocsTime(nightLights.utcHour);
      return withSnippetImports(
        ["DayNightTerminator", "NightLightsLayer"],
        "@/components/ui/flight",
        `<Map center={[60, 30]} zoom={1.3}>
  <DayNightTerminator time="${time}" opacity={0.6} showSun={false} />
  <NightLightsLayer
    time="${time}"
    color="${nightLights.color}"
    opacity={${nightLights.opacity}}
    threshold={${nightLights.threshold}}
    twilight={${nightLights.twilight}}
  />
</Map>`,
      );
    }
    case "jet-stream-layer": {
      const { jetStream } = args;
      return withSnippetImports(
        ["FlightRoute", "JetStreamLayer"],
        "@/components/ui/flight",
        `<Map center={[175, 35]} zoom={1.8}>
  <JetStreamLayer
    bounds={[${JET_STREAM_DOCS_BOUNDS.join(", ")}]}
    showSpeed={${jetStream.showSpeed}}
    speedOpacity={${jetStream.speedOpacity}}
    showStreamlines={${jetStream.showStreamlines}}
    streamlineOpacity={${jetStream.streamlineOpacity}}
    particleCount={${jetStream.particleCount}}
  />
  <FlightRoute
    from="TPE"
    to="SFO"
    tripType="round-trip"
    showAirports
    showLabel
    windsAloft={${jetStream.windsAloft}}
  />
</Map>`,
      );
    }
    case "window-view-guide": {
      const { windowView } = args;
      const panel =
        windowView.panel === "none" ? "{false}" : `"${windowView.panel}"`;
      return withSnippetImports(
        ["FlightRoute", "WindowViewGuide"],
        "@/components/ui/flight",
        `<Map projection={{ type: "globe" }} center={[-45, 55]} zoom={1.6}>
  <FlightRoute from="SFO" to="LHR" showAirports showLabel />
  <WindowViewGuide
    from="SFO"
    to="LHR"
    departure="${windowViewDocsDeparture(windowView.utcHour)}"
    durationMinutes={630}
    maxLandmarkDistanceKm={${windowView.maxLandmarkDistanceKm}}
    aurora={${windowView.aurora}}
    showLabels={${windowView.showLabels}}
    showSightLines={${windowView.showSightLines}}
    panel=${panel}
    compactPanel
  />
</Map>`,
      );
    }
    case "etops-layer": {
      const { etops } = args;
      const { route, center } = ETOPS_DOCS_ROUTES[etops.route];
      const routeProps = route
        ? `\n    from="${route.from}"\n    to="${route.to}"`
        : "";
      return withSnippetImports(
        ["EtopsLayer"],
        "@/components/ui/flight",
        `<Map projection={{ type: "globe" }} center={[${center[0]}, ${center[1]}]} zoom={1.5}>
  <EtopsLayer${routeProps}
    etopsMinutes={${etops.etopsMinutes}}
    speedKnots={${etops.speedKnots}}
    circles="${etops.circles}"
    fillOpacity={${etops.fillOpacity}}
    showAlternates={${etops.showAlternates}}
    showLabels={${etops.showLabels}}
    interactive={${etops.interactive}}
  />
</Map>`,
      );
    }
    case "airspace-avoidance-layer": {
      const { airspace } = args;
      const route = AIRSPACE_DOCS_ROUTES[airspace.route];
      const zones = AIRSPACE_DOCS_ZONE_SETS[airspace.zoneSet]
        .map((zone) => `"${zone}"`)
        .join(", ");
      return withSnippetImports(
        ["AirspaceAvoidanceLayer", "FlightAirport"],
        "@/components/ui/flight",
        `<Map projection={{ type: "globe" }} center={[${route.center[0]}, ${route.center[1]}]} zoom={${route.zoom}}>
  <AirspaceAvoidanceLayer
    from="${route.from}"
    to="${route.to}"
    zones={[${zones}]}
    marginKm={${airspace.marginKm}}
    zoneOpacity={${airspace.zoneOpacity}}
    showGreatCircle={${airspace.showGreatCircle}}
    showZoneLabels={${airspace.showZoneLabels}}
    showWaypoints={${airspace.showWaypoints}}
    showSummary={${airspace.showSummary}}
  />
  <FlightAirport code="${route.from}" />
  <FlightAirport code="${route.to}" />
</Map>`,
      );
    }
    case "aircraft-trail": {
      const { trail } = args;
      const altitudeColorStops = resolveTrailAltitudeColorStops(
        trail.altitudePalette,
      );
      const altitudeColorStopsLine = altitudeColorStops
        ? `    altitudeColorStops={[
${altitudeColorStops
  .map(
    (stop) => `      { altitude: ${stop.altitude}, color: "${stop.color}" },`,
  )
  .join("\n")}
    ]}`
        : null;
      return withSnippetImports(
        ["AircraftTrail"],
        "@/components/ui/flight",
        `<Map center={[130.5, 30.2]} zoom={3.15}>
  <AircraftTrail
    positions={[
      { longitude: 139.78, latitude: 35.55, altitude: 200 },
      { longitude: 135.4, latitude: 32.95, altitude: 23600 },
      { longitude: 129.5, latitude: 30.25, altitude: 39000 },
      { longitude: 127.95, latitude: 28.85, altitude: 35000 },
      { longitude: 126.9, latitude: 27.45, altitude: 27000 },
    ]}
    color="${trail.color}"
${altitudeColorStopsLine ?? ""}
    width={${trail.width}}
    startOpacity={${trail.startOpacity}}
    endOpacity={${trail.endOpacity}}
    showGlow={${trail.showGlow}}
    showAircraft={${trail.showAircraft}}
    iconSize={${trail.iconSize}}
  />
</Map>`,
      );
    }
    case "flight-flow": {
      const { flow } = args;
      return withSnippetImports(
        ["FlightFlow"],
        "@/components/ui/flight",
        `<Map center={[123.5, 25]} zoom={3.05}>
  <FlightFlow
    routes={[
      { from: "HND", to: "TPE", value: 14 },
      { from: "ICN", to: "TPE", value: 8 },
      { from: "HKG", to: "TPE", value: 11 },
      { from: "BKK", to: "TPE", value: 7 },
      { from: "MNL", to: "TPE", value: 6 },
    ]}
    color="${flow.color}"
    showRoutes={${flow.showRoutes}}
    routeColor="${flow.routeColor}"
    routeOpacity={${flow.routeOpacity}}
    routeWidth={${flow.routeWidth}}
    animate={${flow.animate}}
    aircraftCount={${flow.aircraftCount}}
    aircraftSize={${flow.aircraftSize}}
    duration={${flow.duration}}
    npoints={${flow.npoints}}
  />
</Map>`,
      );
    }
    case "satellite-orbit": {
      return withSnippetImports(
        ["SatelliteOrbit"],
        "@/components/ui/satellite-orbit",
        buildSatelliteOrbitSnippet(args.satellite),
      );
    }
    case "satellite-orbits": {
      const satellites = args.satellites;
      const sharedLines = [
        `    orbits={[`,
        `      { inclination: 51.6, ascendingNode: -28, name: "ISS" },`,
        `      { inclination: 97.4, ascendingNode: 38, name: "NOAA-20" },`,
        `      { inclination: 53, ascendingNode: -120, name: "Starlink" },`,
        `    ]}`,
        `    duration={${satellites.duration}}`,
        `    altitudePx={${satellites.altitudePx}}`,
        satellites.satelliteConnectorColor
          ? `    satelliteConnectorColor="${satellites.satelliteConnectorColor}"`
          : null,
        satellites.satelliteIconSvg
          ? `    satelliteIconSvg={\`${satellites.satelliteIconSvg
              .replaceAll("\\", "\\\\")
              .replaceAll("`", "\\`")
              .replaceAll("${", "\\${")}\`}`
          : null,
        `    showGlow={${satellites.showGlow}}`,
        `    showConnector={${satellites.showConnector}}`,
        `    connectorLineStyle="${satellites.connectorLineStyle}"`,
        `    animate={${
          satellites.animate ? `{ duration: ${satellites.duration} }` : "false"
        }}`,
        `    showLabel={${satellites.showLabel}}`,
        `    labelPosition="${satellites.labelPosition}"`,
        satellites.satelliteIconRotationOffset !== undefined
          ? `    satelliteIconRotationOffset={${satellites.satelliteIconRotationOffset}}`
          : null,
      ]
        .filter((line): line is string => line !== null)
        .join("\n");

      return withSnippetImports(
        ["SatelliteOrbits"],
        "@/components/ui/satellite-orbit",
        `<Map projection={{ type: "globe" }} center={[8, 16]} zoom={1.05}>
  <SatelliteOrbits
${sharedLines}
  />
</Map>`,
      );
    }
  }
}
