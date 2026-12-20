"use client";

import { useReducedMotion } from "framer-motion";
import { CopyButton } from "@/components/ui/copy-button";

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import { mapStyles } from "@/components/home/home-config";
import { useResponsiveZoom } from "@/lib/map-responsive-zoom";
import { Map } from "@/components/ui/map";
import { ShikiCodeBlock } from "@/components/ui/shiki-code-block";

import {
  buildSnippet,
  renderComponentPreview,
  type AircraftTrailPlayground,
  type AirportPlayground,
  type ComponentPreviewArgs,
  type FlightFlowPlayground,
  type FlightNetworkPlayground,
  type FlightRangePlayground,
  type DayNightTerminatorPlayground,
  type JetStreamLayerPlayground,
  type NightLightsLayerPlayground,
  type WindowViewGuidePlayground,
  type EtopsLayerPlayground,
  ETOPS_DOCS_ROUTES,
  type AirspaceAvoidanceLayerPlayground,
  AIRSPACE_DOCS_ROUTES,
  AIRSPACE_DOCS_ZONE_SETS,
  type FlightChaseCameraPlayground,
  CHASE_CAMERA_DOCS_ROUTES,
  type FlightTimeZonesPlayground,
  TIME_ZONE_DOCS_FLIGHTS,
  type FlightAltitudeProfilePlayground,
  ALTITUDE_DOCS_ROUTES,
  type FlightRouteLabelPlayground,
  type FlightRouteLikePlayground,
  type FlightTrackerPlayground,
} from "./component-docs-helpers";
import {
  componentDocs,
  satelliteComponentDocs,
  type ComponentDoc,
} from "./component-docs-config";
import { DocsMapMountWhenVisible } from "./docs-map-mount-when-visible";
import { PropsTable, type ControlConfig, type ControlMap } from "./props-table";
import {
  DEFAULT_SATELLITE_ORBIT_PLAYGROUND,
  type SatelliteOrbitPlayground,
} from "@/components/satellite/satellite-orbit-playground-controls";

const SATELLITE_ICON_SVG_PLACEHOLDER =
  '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">\n  <path d="..." />\n</svg>';

const DEFAULT_AIRPORT: AirportPlayground = {
  showLabel: true,
  labelPosition: "top",
};

const DEFAULT_ROUTE_LIKE: FlightRouteLikePlayground = {
  showAirports: true,
  showLabel: true,
  hoverEffect: true,
  animate: true,
  tripType: "round-trip",
  lineStyle: "solid",
};

const FLIGHT_ROUTE_COLOR_LIGHT = "#0a0a0a";

const noopViewportChange = () => {};
const FLIGHT_ROUTE_COLOR_DARK = "#e8e8e8";

const DEFAULT_FLIGHT_TRACKER: FlightTrackerPlayground = {
  progress: 0.58,
  completedColor: "#0f172a",
  remainingColor: "#94a3b8",
  width: 3,
  showAirports: true,
  showLabel: true,
  altitude: 36000,
  speed: 486,
  showInfo: true,
  iconSize: 26,
  npoints: 140,
};

const DEFAULT_FLIGHT_ROUTE_LABEL: FlightRouteLabelPlayground = {
  label: "BR 198 · 42 min",
  mode: "aircraft",
  position: 0.08,
  rotate: false,
  offset: [0, 0],
  size: "md",
  labelPosition: "right",
  animate: true,
  duration: 7200,
  loop: true,
  iconSize: 22,
  npoints: 100,
};

const DEFAULT_FLIGHT_NETWORK: FlightNetworkPlayground = {
  color: "#64748b",
  highlightColor: "#0f172a",
  minRouteWidth: 0.75,
  maxRouteWidth: 2.75,
  minNodeSize: 3,
  maxNodeSize: 7.5,
  showLabels: true,
  selectedAirport: null,
  npoints: 100,
};

const DEFAULT_FLIGHT_RANGE: FlightRangePlayground = {
  outlineWidth: 1.5,
  showOrigin: true,
  showLabel: true,
  steps: 128,
};

/** Playground times on the docs' reference date, every three hours. */
const DAY_NIGHT_TIME_OPTIONS = Array.from(
  { length: 8 },
  (_, index) => `${String(index * 3).padStart(2, "0")}:00 UTC`,
);

const DEFAULT_DAY_NIGHT: DayNightTerminatorPlayground = {
  utcHour: 0,
  opacity: 0.32,
  twilight: true,
  showLine: true,
  showSun: true,
};

const DEFAULT_NIGHT_LIGHTS: NightLightsLayerPlayground = {
  utcHour: 21,
  color: "#ffd27a",
  opacity: 0.95,
  threshold: 0.18,
  twilight: true,
};

const DEFAULT_JET_STREAM: JetStreamLayerPlayground = {
  showSpeed: true,
  speedOpacity: 0.55,
  showStreamlines: true,
  streamlineOpacity: 0.5,
  particleCount: 900,
  windsAloft: true,
};

/** Departure hours offered in the window view playground, every three hours. */
const WINDOW_VIEW_HOUR_OPTIONS = Array.from(
  { length: 8 },
  (_, index) => `${String(index * 3).padStart(2, "0")}:00 UTC`,
);

const DEFAULT_WINDOW_VIEW: WindowViewGuidePlayground = {
  utcHour: 21,
  maxLandmarkDistanceKm: 150,
  aurora: true,
  showLabels: true,
  showSightLines: true,
  panel: "bottom-left",
};

const DEFAULT_ETOPS: EtopsLayerPlayground = {
  route: "TPE → SFO",
  etopsMinutes: 120,
  speedKnots: 420,
  circles: "route",
  fillOpacity: 0.06,
  showAlternates: true,
  showLabels: true,
  interactive: true,
};

const ETOPS_MINUTE_OPTIONS = ["60", "120", "180", "330"];

const DEFAULT_AIRSPACE: AirspaceAvoidanceLayerPlayground = {
  route: "TPE → LHR",
  zoneSet: "russia, ukraine, belarus",
  marginKm: 25,
  zoneOpacity: 0.16,
  showGreatCircle: true,
  showZoneLabels: true,
  showWaypoints: true,
  showSummary: true,
};

const DEFAULT_AIRCRAFT_TRAIL: AircraftTrailPlayground = {
  color: "#0f172a",
  altitudePalette: "aviation",
  width: 2.5,
  startOpacity: 0.42,
  endOpacity: 1,
  showGlow: true,
  showAircraft: true,
  iconSize: 24,
};

const DEFAULT_FLIGHT_FLOW: FlightFlowPlayground = {
  color: "#f59e0b",
  showRoutes: false,
  routeColor: "#94a3b8",
  routeOpacity: 0.16,
  routeWidth: 1,
  animate: true,
  aircraftCount: 30,
  aircraftSize: 18,
  duration: 12000,
  npoints: 100,
};

const TIME_ZONE_DEPARTURE_OPTIONS = [
  "07:30",
  "10:00",
  "13:15",
  "16:45",
  "19:00",
  "21:10",
  "23:40",
];

const DEFAULT_TIME_ZONES: FlightTimeZonesPlayground = {
  route: "TPE \u2192 LAX",
  departure: "23:40",
  showDateLine: true,
  showZones: true,
  hour12: false,
};

const DEFAULT_ALTITUDE_PROFILE: FlightAltitudeProfilePlayground = {
  route: "KTM \u2192 PEK",
  cruiseAltitudeFt: 37000,
  units: "ft",
  terrain: true,
};

const ALTITUDE_CRUISE_OPTIONS = ["31000", "35000", "37000", "39000", "41000"];

const DEFAULT_CHASE_CAMERA: FlightChaseCameraPlayground = {
  route: "TPE \u2192 SFO",
  mode: "chase",
  orbitSpeed: 12,
  smoothing: 0.45,
  showControls: true,
};

function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function booleanControl(
  value: boolean,
  onChange: (value: boolean) => void,
  disabled = false,
): ControlConfig {
  return { kind: "toggle", value, onChange, disabled };
}

function getThemeAwareRouteColor() {
  if (typeof window === "undefined") {
    return FLIGHT_ROUTE_COLOR_LIGHT;
  }

  if (document.documentElement.classList.contains("dark")) {
    return FLIGHT_ROUTE_COLOR_DARK;
  }

  if (document.documentElement.classList.contains("light")) {
    return FLIGHT_ROUTE_COLOR_LIGHT;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? FLIGHT_ROUTE_COLOR_DARK
    : FLIGHT_ROUTE_COLOR_LIGHT;
}

function useThemeAwareRouteColor() {
  const [color, setColor] = useState(FLIGHT_ROUTE_COLOR_LIGHT);

  useEffect(() => {
    const syncColor = () => setColor(getThemeAwareRouteColor());

    syncColor();

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const observer = new MutationObserver(syncColor);

    mediaQuery.addEventListener("change", syncColor);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      mediaQuery.removeEventListener("change", syncColor);
      observer.disconnect();
    };
  }, []);

  return color;
}

function routeLikeControls(
  play: FlightRouteLikePlayground,
  themeColor: string,
  set: Dispatch<SetStateAction<FlightRouteLikePlayground>>,
): ControlMap {
  return {
    color: {
      kind: "color",
      value: play.color ?? themeColor,
      onChange: (value) => set((prev) => ({ ...prev, color: value })),
    },
    showAirports: booleanControl(play.showAirports, (value) =>
      set((prev) => ({ ...prev, showAirports: value })),
    ),
    showLabel: booleanControl(play.showLabel, (value) =>
      set((prev) => ({ ...prev, showLabel: value })),
    ),
    hoverEffect: booleanControl(play.hoverEffect, (value) =>
      set((prev) => ({ ...prev, hoverEffect: value })),
    ),
    animate: booleanControl(play.animate, (value) =>
      set((prev) => ({ ...prev, animate: value })),
    ),
    tripType: {
      kind: "select",
      value: play.tripType,
      onChange: (value) =>
        set((prev) => ({
          ...prev,
          tripType: value as FlightRouteLikePlayground["tripType"],
        })),
      options: ["one-way", "round-trip"],
    },
    lineStyle: {
      kind: "select",
      value: play.lineStyle,
      onChange: (value) =>
        set((prev) => ({
          ...prev,
          lineStyle: value as FlightRouteLikePlayground["lineStyle"],
        })),
      options: ["solid", "dash", "dot"],
    },
  };
}

function DocSectionShell({
  component,
  snippet,
  controls,
  previewArgs,
  mapCenter = component.mapCenter,
  mapZoom = component.mapZoom,
}: {
  component: ComponentDoc;
  snippet: string;
  controls: ControlMap;
  previewArgs: ComponentPreviewArgs;
  /** Overrides the component's default camera centre */
  mapCenter?: [number, number];
  /** Overrides the component's default zoom */
  mapZoom?: number;
}) {
  const zoom = useResponsiveZoom(mapZoom);
  const reducedMotion = useReducedMotion();
  // A stable object: the controlled map re-applies its viewport whenever
  // this changes, which would fight camera controllers in the preview.
  const viewport = useMemo(
    () => ({ center: mapCenter, zoom }),
    [mapCenter, zoom],
  );

  return (
    <section
      id={component.id}
      className="min-w-0 scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-7"
    >
      <ChapterEyebrow id={component.id} />
      <h2 className="mt-3 text-2xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-[28px]">
        {component.name}
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        {component.description}
      </p>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        <DocsMapMountWhenVisible>
          <Map
            className="h-80 w-full sm:h-96"
            viewport={viewport}
            onViewportChange={noopViewportChange}
            styles={mapStyles}
            projection={component.projection}
            // Map spreads its props into MapLibre, where an explicit
            // undefined would override the single-world default.
            {...(component.renderWorldCopies
              ? { renderWorldCopies: true }
              : {})}
          >
            {renderComponentPreview(previewArgs, !reducedMotion)}
          </Map>
        </DocsMapMountWhenVisible>
      </div>

      <div className="code-surface mt-4 overflow-hidden rounded-xl bg-slate-950 text-slate-100">
        <div className="flex items-center justify-between border-b border-white/10 px-4 font-mono text-[10px] text-slate-300">
          <span>USAGE · TSX</span>
          <CopyButton
            key={snippet}
            text={snippet}
            label={`Copy ${component.name} example`}
            className="hover:bg-white/10"
          />
        </div>
        <div className="custom-scrollbar max-w-full overflow-x-auto px-4 py-4 text-xs leading-6">
          <ShikiCodeBlock code={snippet} />
        </div>
      </div>

      {reducedMotion ? (
        <p className="mt-3 text-xs text-slate-500">
          Preview animations are off to respect your reduced motion preference.
        </p>
      ) : null}

      <h3 className="mt-5 text-lg font-semibold text-slate-900">Props</h3>
      <div className="mt-3">
        <PropsTable props={component.props} controls={controls} />
      </div>

      {component.extra?.map((extraTable, index) => (
        <div
          key={`${component.id}-extra-${index}-${extraTable.title}`}
          className="mt-5"
        >
          <h4 className="text-base font-semibold text-slate-900">
            {extraTable.title}
          </h4>
          <div className="mt-3">
            <PropsTable props={extraTable.props} />
          </div>
        </div>
      ))}
    </section>
  );
}

function AirportDocSection({ component }: { component: ComponentDoc }) {
  const [airport, setAirport] = useState<AirportPlayground>(DEFAULT_AIRPORT);

  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-airport", airport }),
    [airport],
  );

  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);

  const controls = useMemo((): ControlMap => {
    return {
      showLabel: booleanControl(airport.showLabel, (value) =>
        setAirport((prev) => ({ ...prev, showLabel: value })),
      ),
      labelPosition: {
        kind: "select",
        value: airport.labelPosition,
        onChange: (value) =>
          setAirport((prev) => ({
            ...prev,
            labelPosition: value as AirportPlayground["labelPosition"],
          })),
        options: ["top", "bottom"],
      },
    };
  }, [airport]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightRouteDocSection({ component }: { component: ComponentDoc }) {
  const themeColor = useThemeAwareRouteColor();
  const [route, setRoute] =
    useState<FlightRouteLikePlayground>(DEFAULT_ROUTE_LIKE);

  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-route", route }),
    [route],
  );

  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);

  const controls = useMemo(
    () => routeLikeControls(route, themeColor, setRoute),
    [route, themeColor],
  );

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightRoutesDocSection({ component }: { component: ComponentDoc }) {
  const themeColor = useThemeAwareRouteColor();
  const [routes, setRoutes] =
    useState<FlightRouteLikePlayground>(DEFAULT_ROUTE_LIKE);

  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-routes", routes }),
    [routes],
  );

  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);

  const controls = useMemo(
    () => routeLikeControls(routes, themeColor, setRoutes),
    [routes, themeColor],
  );

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightMultiRouteDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  const themeColor = useThemeAwareRouteColor();
  const [multiRoute, setMultiRoute] =
    useState<FlightRouteLikePlayground>(DEFAULT_ROUTE_LIKE);

  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-multi-route", multiRoute }),
    [multiRoute],
  );

  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);

  const controls = useMemo(
    () => routeLikeControls(multiRoute, themeColor, setMultiRoute),
    [multiRoute, themeColor],
  );

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function SatelliteOrbitDocSection({ component }: { component: ComponentDoc }) {
  const themeColor = useThemeAwareRouteColor();
  const [satellite, setSatellite] = useState<SatelliteOrbitPlayground>(
    DEFAULT_SATELLITE_ORBIT_PLAYGROUND,
  );

  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "satellite-orbit", satellite }),
    [satellite],
  );

  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);

  const controls = useMemo((): ControlMap => {
    return {
      inclination: {
        kind: "number",
        value: satellite.inclination,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, inclination: value })),
        step: 0.5,
      },
      ascendingNode: {
        kind: "number",
        value: satellite.ascendingNode,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, ascendingNode: value })),
        step: 1,
      },
      altitudePx: {
        kind: "number",
        value: satellite.altitudePx,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, altitudePx: value })),
        step: 1,
      },
      orbitWidth: {
        kind: "number",
        value: satellite.orbitWidth,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, orbitWidth: value })),
        step: 0.1,
      },
      groundTrackWidth: {
        kind: "number",
        value: satellite.groundTrackWidth,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, groundTrackWidth: value })),
        step: 0.1,
      },
      orbitColor: {
        kind: "color",
        value: satellite.orbitColor || themeColor,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, orbitColor: value })),
      },
      orbitGlowColor: {
        kind: "color",
        value: satellite.orbitGlowColor || "#0f172a",
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, orbitGlowColor: value })),
      },
      groundTrackColor: {
        kind: "color",
        value: satellite.groundTrackColor || "#64748b",
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, groundTrackColor: value })),
      },
      satelliteConnectorColor: {
        kind: "color",
        value: satellite.satelliteConnectorColor || "#64748b",
        onChange: (value) =>
          setSatellite((prev) => ({
            ...prev,
            satelliteConnectorColor: value,
          })),
      },
      showGlow: booleanControl(satellite.showGlow, (value) =>
        setSatellite((prev) => ({ ...prev, showGlow: value })),
      ),
      showConnector: booleanControl(satellite.showConnector, (value) =>
        setSatellite((prev) => ({ ...prev, showConnector: value })),
      ),
      orbitLineStyle: {
        kind: "select",
        value: satellite.orbitLineStyle,
        onChange: (value) =>
          setSatellite((prev) => ({
            ...prev,
            orbitLineStyle: value as SatelliteOrbitPlayground["orbitLineStyle"],
          })),
        options: ["solid", "dash", "dot"],
      },
      groundTrackLineStyle: {
        kind: "select",
        value: satellite.groundTrackLineStyle,
        onChange: (value) =>
          setSatellite((prev) => ({
            ...prev,
            groundTrackLineStyle:
              value as SatelliteOrbitPlayground["groundTrackLineStyle"],
          })),
        options: ["solid", "dash", "dot"],
      },
      connectorLineStyle: {
        kind: "select",
        value: satellite.connectorLineStyle,
        onChange: (value) =>
          setSatellite((prev) => ({
            ...prev,
            connectorLineStyle:
              value as SatelliteOrbitPlayground["connectorLineStyle"],
          })),
        options: ["solid", "dash", "dot"],
      },
      animate: booleanControl(satellite.animate, (value) =>
        setSatellite((prev) => ({ ...prev, animate: value })),
      ),
      duration: {
        kind: "number",
        value: satellite.duration,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, duration: value })),
        step: 500,
        disabled: !satellite.animate,
      },
      name: {
        kind: "text",
        value: satellite.name,
        onChange: (value) => setSatellite((prev) => ({ ...prev, name: value })),
      },
      showLabel: booleanControl(satellite.showLabel, (value) =>
        setSatellite((prev) => ({ ...prev, showLabel: value })),
      ),
      labelPosition: {
        kind: "select",
        value: satellite.labelPosition,
        onChange: (value) =>
          setSatellite((prev) => ({
            ...prev,
            labelPosition: value as SatelliteOrbitPlayground["labelPosition"],
          })),
        options: ["top", "right", "bottom", "left"],
        disabled: !satellite.showLabel,
      },
      satelliteIconSvg: {
        kind: "textarea",
        value: satellite.satelliteIconSvg,
        onChange: (value) =>
          setSatellite((prev) => ({ ...prev, satelliteIconSvg: value })),
        placeholder: SATELLITE_ICON_SVG_PLACEHOLDER,
      },
      satelliteIconRotationOffset: {
        kind: "number",
        value: satellite.satelliteIconRotationOffset,
        onChange: (value) =>
          setSatellite((prev) => ({
            ...prev,
            satelliteIconRotationOffset: value,
          })),
        step: 1,
      },
    };
  }, [satellite, themeColor]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function SatelliteOrbitsDocSection({ component }: { component: ComponentDoc }) {
  const [satellites, setSatellites] = useState<SatelliteOrbitPlayground>(
    DEFAULT_SATELLITE_ORBIT_PLAYGROUND,
  );

  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "satellite-orbits", satellites }),
    [satellites],
  );

  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);

  const controls = useMemo((): ControlMap => {
    return {
      duration: {
        kind: "number",
        value: satellites.duration,
        onChange: (value) =>
          setSatellites((prev) => ({ ...prev, duration: value })),
        step: 500,
        disabled: !satellites.animate,
      },
      altitudePx: {
        kind: "number",
        value: satellites.altitudePx,
        onChange: (value) =>
          setSatellites((prev) => ({ ...prev, altitudePx: value })),
        step: 1,
      },
      satelliteConnectorColor: {
        kind: "color",
        value: satellites.satelliteConnectorColor || "#64748b",
        onChange: (value) =>
          setSatellites((prev) => ({
            ...prev,
            satelliteConnectorColor: value,
          })),
      },
      satelliteIconSvg: {
        kind: "textarea",
        value: satellites.satelliteIconSvg,
        onChange: (value) =>
          setSatellites((prev) => ({ ...prev, satelliteIconSvg: value })),
        placeholder: SATELLITE_ICON_SVG_PLACEHOLDER,
      },
      satelliteIconRotationOffset: {
        kind: "number",
        value: satellites.satelliteIconRotationOffset,
        onChange: (value) =>
          setSatellites((prev) => ({
            ...prev,
            satelliteIconRotationOffset: value,
          })),
        step: 1,
      },
      showGlow: booleanControl(satellites.showGlow, (value) =>
        setSatellites((prev) => ({ ...prev, showGlow: value })),
      ),
      showConnector: booleanControl(satellites.showConnector, (value) =>
        setSatellites((prev) => ({ ...prev, showConnector: value })),
      ),
      connectorLineStyle: {
        kind: "select",
        value: satellites.connectorLineStyle,
        onChange: (value) =>
          setSatellites((prev) => ({
            ...prev,
            connectorLineStyle:
              value as SatelliteOrbitPlayground["connectorLineStyle"],
          })),
        options: ["solid", "dash", "dot"],
      },
      animate: booleanControl(satellites.animate, (value) =>
        setSatellites((prev) => ({ ...prev, animate: value })),
      ),
      showLabel: booleanControl(satellites.showLabel, (value) =>
        setSatellites((prev) => ({ ...prev, showLabel: value })),
      ),
      labelPosition: {
        kind: "select",
        value: satellites.labelPosition,
        onChange: (value) =>
          setSatellites((prev) => ({
            ...prev,
            labelPosition: value as SatelliteOrbitPlayground["labelPosition"],
          })),
        options: ["top", "right", "bottom", "left"],
        disabled: !satellites.showLabel,
      },
    };
  }, [satellites]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightTrackerDocSection({ component }: { component: ComponentDoc }) {
  const [rawTracker, setTracker] = useState<FlightTrackerPlayground>(
    DEFAULT_FLIGHT_TRACKER,
  );
  // Until someone picks a colour, ink the flown segment for the site theme
  // so it stays visible on the dark basemap.
  const [customCompleted, setCustomCompleted] = useState<string | null>(null);
  const themeColor = useThemeAwareRouteColor();
  const tracker = useMemo(
    () => ({ ...rawTracker, completedColor: customCompleted ?? themeColor }),
    [rawTracker, customCompleted, themeColor],
  );
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-tracker", tracker }),
    [tracker],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      progress: {
        kind: "number",
        value: tracker.progress,
        onChange: (value) =>
          setTracker((prev) => ({
            ...prev,
            progress: clampNumber(value, 0, 1),
          })),
        step: 0.05,
      },
      completedColor: {
        kind: "color",
        value: tracker.completedColor,
        onChange: (value) => setCustomCompleted(value),
      },
      remainingColor: {
        kind: "color",
        value: tracker.remainingColor,
        onChange: (value) =>
          setTracker((prev) => ({ ...prev, remainingColor: value })),
      },
      width: {
        kind: "number",
        value: tracker.width,
        onChange: (value) =>
          setTracker((prev) => ({
            ...prev,
            width: clampNumber(value, 0.5, 12),
          })),
        step: 0.5,
      },
      showAirports: booleanControl(tracker.showAirports, (value) =>
        setTracker((prev) => ({ ...prev, showAirports: value })),
      ),
      showLabel: {
        ...booleanControl(tracker.showLabel, (value) =>
          setTracker((prev) => ({ ...prev, showLabel: value })),
        ),
        disabled: !tracker.showAirports,
      },
      altitude: {
        kind: "number",
        value: tracker.altitude,
        onChange: (value) =>
          setTracker((prev) => ({
            ...prev,
            altitude: clampNumber(value, 0, 70000),
          })),
        step: 1000,
      },
      speed: {
        kind: "number",
        value: tracker.speed,
        onChange: (value) =>
          setTracker((prev) => ({
            ...prev,
            speed: clampNumber(value, 0, 1500),
          })),
        step: 10,
      },
      showInfo: booleanControl(tracker.showInfo, (value) =>
        setTracker((prev) => ({ ...prev, showInfo: value })),
      ),
      iconSize: {
        kind: "number",
        value: tracker.iconSize,
        onChange: (value) =>
          setTracker((prev) => ({
            ...prev,
            iconSize: clampNumber(value, 8, 64),
          })),
        step: 1,
      },
      npoints: {
        kind: "number",
        value: tracker.npoints,
        onChange: (value) =>
          setTracker((prev) => ({
            ...prev,
            npoints: Math.round(clampNumber(value, 16, 500)),
          })),
        step: 10,
      },
    };
  }, [tracker]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightRouteLabelDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  const [routeLabel, setRouteLabel] = useState<FlightRouteLabelPlayground>(
    DEFAULT_FLIGHT_ROUTE_LABEL,
  );
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-route-label", routeLabel }),
    [routeLabel],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    const isAircraftMode = routeLabel.mode === "aircraft";
    return {
      mode: {
        kind: "select",
        value: routeLabel.mode,
        onChange: (value) =>
          setRouteLabel((prev) => ({
            ...prev,
            mode: value as FlightRouteLabelPlayground["mode"],
            position: value === "aircraft" ? 0.08 : 0.5,
            rotate: value === "route",
          })),
        options: ["route", "aircraft"],
      },
      children: {
        kind: "text",
        value: routeLabel.label,
        onChange: (value) =>
          setRouteLabel((prev) => ({ ...prev, label: value })),
      },
      position: {
        kind: "number",
        value: routeLabel.position,
        onChange: (value) =>
          setRouteLabel((prev) => ({
            ...prev,
            position: clampNumber(value, 0, 1),
          })),
        step: 0.05,
      },
      rotate: booleanControl(
        routeLabel.rotate,
        (value) => setRouteLabel((prev) => ({ ...prev, rotate: value })),
        isAircraftMode,
      ),
      offset: {
        kind: "number-pair",
        value: routeLabel.offset,
        onChange: (value) =>
          setRouteLabel((prev) => ({ ...prev, offset: value })),
        labels: ["x", "y"],
        step: 1,
      },
      size: {
        kind: "select",
        value: routeLabel.size,
        onChange: (value) =>
          setRouteLabel((prev) => ({
            ...prev,
            size: value as FlightRouteLabelPlayground["size"],
          })),
        options: ["sm", "md", "lg"],
      },
      labelPosition: {
        kind: "select",
        value: routeLabel.labelPosition,
        onChange: (value) =>
          setRouteLabel((prev) => ({
            ...prev,
            labelPosition: value as FlightRouteLabelPlayground["labelPosition"],
          })),
        options: ["top", "right", "bottom", "left"],
        disabled: !isAircraftMode,
      },
      animate: booleanControl(
        routeLabel.animate,
        (value) => setRouteLabel((prev) => ({ ...prev, animate: value })),
        !isAircraftMode,
      ),
      iconSize: {
        kind: "number",
        value: routeLabel.iconSize,
        onChange: (value) =>
          setRouteLabel((prev) => ({
            ...prev,
            iconSize: Math.round(clampNumber(value, 8, 64)),
          })),
        step: 1,
        disabled: !isAircraftMode,
      },
      npoints: {
        kind: "number",
        value: routeLabel.npoints,
        onChange: (value) =>
          setRouteLabel((prev) => ({
            ...prev,
            npoints: Math.round(clampNumber(value, 16, 500)),
          })),
        step: 10,
      },
    };
  }, [routeLabel]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightNetworkDocSection({ component }: { component: ComponentDoc }) {
  const [network, setNetwork] = useState<FlightNetworkPlayground>(
    DEFAULT_FLIGHT_NETWORK,
  );
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-network", network }),
    [network],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      color: {
        kind: "color",
        value: network.color,
        onChange: (value) => setNetwork((prev) => ({ ...prev, color: value })),
      },
      highlightColor: {
        kind: "color",
        value: network.highlightColor,
        onChange: (value) =>
          setNetwork((prev) => ({ ...prev, highlightColor: value })),
      },
      minRouteWidth: {
        kind: "number",
        value: network.minRouteWidth,
        onChange: (value) =>
          setNetwork((prev) => ({
            ...prev,
            minRouteWidth: clampNumber(value, 0.25, 8),
          })),
        step: 0.25,
      },
      maxRouteWidth: {
        kind: "number",
        value: network.maxRouteWidth,
        onChange: (value) =>
          setNetwork((prev) => ({
            ...prev,
            maxRouteWidth: clampNumber(value, 0.5, 16),
          })),
        step: 0.25,
      },
      minNodeSize: {
        kind: "number",
        value: network.minNodeSize,
        onChange: (value) =>
          setNetwork((prev) => ({
            ...prev,
            minNodeSize: clampNumber(value, 1, 20),
          })),
        step: 0.5,
      },
      maxNodeSize: {
        kind: "number",
        value: network.maxNodeSize,
        onChange: (value) =>
          setNetwork((prev) => ({
            ...prev,
            maxNodeSize: clampNumber(value, 1, 32),
          })),
        step: 0.5,
      },
      showLabels: booleanControl(network.showLabels, (value) =>
        setNetwork((prev) => ({ ...prev, showLabels: value })),
      ),
      selectedAirport: {
        kind: "select",
        value: network.selectedAirport ?? "none",
        onChange: (value) =>
          setNetwork((prev) => ({
            ...prev,
            selectedAirport: value === "none" ? null : value,
          })),
        options: ["none", "TPE", "HND", "SIN", "BKK", "HKG"],
      },
      npoints: {
        kind: "number",
        value: network.npoints,
        onChange: (value) =>
          setNetwork((prev) => ({
            ...prev,
            npoints: Math.round(clampNumber(value, 16, 500)),
          })),
        step: 10,
      },
    };
  }, [network]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightRangeDocSection({ component }: { component: ComponentDoc }) {
  const [range, setRange] =
    useState<FlightRangePlayground>(DEFAULT_FLIGHT_RANGE);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-range", range }),
    [range],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      outlineWidth: {
        kind: "number",
        value: range.outlineWidth,
        onChange: (value) =>
          setRange((prev) => ({
            ...prev,
            outlineWidth: clampNumber(value, 0, 12),
          })),
        step: 0.25,
      },
      showOrigin: booleanControl(range.showOrigin, (value) =>
        setRange((prev) => ({ ...prev, showOrigin: value })),
      ),
      showLabel: {
        ...booleanControl(range.showLabel, (value) =>
          setRange((prev) => ({ ...prev, showLabel: value })),
        ),
        disabled: !range.showOrigin,
      },
      steps: {
        kind: "number",
        value: range.steps,
        onChange: (value) =>
          setRange((prev) => ({
            ...prev,
            steps: Math.round(clampNumber(value, 32, 720)),
          })),
        step: 16,
      },
    };
  }, [range]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function DayNightTerminatorDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  const [dayNight, setDayNight] =
    useState<DayNightTerminatorPlayground>(DEFAULT_DAY_NIGHT);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "day-night-terminator", dayNight }),
    [dayNight],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      time: {
        kind: "select",
        value: DAY_NIGHT_TIME_OPTIONS[dayNight.utcHour / 3],
        onChange: (value) =>
          setDayNight((prev) => ({
            ...prev,
            utcHour: DAY_NIGHT_TIME_OPTIONS.indexOf(value) * 3,
          })),
        options: DAY_NIGHT_TIME_OPTIONS,
      },
      opacity: {
        kind: "number",
        value: dayNight.opacity,
        onChange: (value) =>
          setDayNight((prev) => ({
            ...prev,
            opacity: clampNumber(value, 0, 1),
          })),
        step: 0.04,
      },
      twilight: booleanControl(dayNight.twilight, (value) =>
        setDayNight((prev) => ({ ...prev, twilight: value })),
      ),
      showLine: booleanControl(dayNight.showLine, (value) =>
        setDayNight((prev) => ({ ...prev, showLine: value })),
      ),
      showSun: booleanControl(dayNight.showSun, (value) =>
        setDayNight((prev) => ({ ...prev, showSun: value })),
      ),
    };
  }, [dayNight]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function NightLightsLayerDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  const [nightLights, setNightLights] =
    useState<NightLightsLayerPlayground>(DEFAULT_NIGHT_LIGHTS);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "night-lights-layer", nightLights }),
    [nightLights],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      time: {
        kind: "select",
        value: DAY_NIGHT_TIME_OPTIONS[nightLights.utcHour / 3],
        onChange: (value) =>
          setNightLights((prev) => ({
            ...prev,
            utcHour: DAY_NIGHT_TIME_OPTIONS.indexOf(value) * 3,
          })),
        options: DAY_NIGHT_TIME_OPTIONS,
      },
      color: {
        kind: "color",
        value: nightLights.color,
        onChange: (value) =>
          setNightLights((prev) => ({ ...prev, color: value })),
      },
      opacity: {
        kind: "number",
        value: nightLights.opacity,
        onChange: (value) =>
          setNightLights((prev) => ({
            ...prev,
            opacity: clampNumber(value, 0, 1),
          })),
        step: 0.05,
      },
      threshold: {
        kind: "number",
        value: nightLights.threshold,
        onChange: (value) =>
          setNightLights((prev) => ({
            ...prev,
            threshold: clampNumber(value, 0, 0.95),
          })),
        step: 0.02,
      },
      twilight: booleanControl(nightLights.twilight, (value) =>
        setNightLights((prev) => ({ ...prev, twilight: value })),
      ),
    };
  }, [nightLights]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function JetStreamLayerDocSection({ component }: { component: ComponentDoc }) {
  const [jetStream, setJetStream] =
    useState<JetStreamLayerPlayground>(DEFAULT_JET_STREAM);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "jet-stream-layer", jetStream }),
    [jetStream],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      showSpeed: booleanControl(jetStream.showSpeed, (value) =>
        setJetStream((prev) => ({ ...prev, showSpeed: value })),
      ),
      speedOpacity: {
        kind: "number",
        value: jetStream.speedOpacity,
        onChange: (value) =>
          setJetStream((prev) => ({
            ...prev,
            speedOpacity: clampNumber(value, 0, 1),
          })),
        step: 0.05,
        disabled: !jetStream.showSpeed,
      },
      showStreamlines: booleanControl(jetStream.showStreamlines, (value) =>
        setJetStream((prev) => ({ ...prev, showStreamlines: value })),
      ),
      streamlineOpacity: {
        kind: "number",
        value: jetStream.streamlineOpacity,
        onChange: (value) =>
          setJetStream((prev) => ({
            ...prev,
            streamlineOpacity: clampNumber(value, 0, 1),
          })),
        step: 0.05,
        disabled: !jetStream.showStreamlines,
      },
      particleCount: {
        kind: "number",
        value: jetStream.particleCount,
        onChange: (value) =>
          setJetStream((prev) => ({
            ...prev,
            particleCount: Math.round(clampNumber(value, 0, 4000)),
          })),
        step: 100,
        disabled: !jetStream.showStreamlines,
      },
    };
  }, [jetStream]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function WindowViewGuideDocSection({ component }: { component: ComponentDoc }) {
  const [windowView, setWindowView] =
    useState<WindowViewGuidePlayground>(DEFAULT_WINDOW_VIEW);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "window-view-guide", windowView }),
    [windowView],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      departure: {
        kind: "select",
        value: WINDOW_VIEW_HOUR_OPTIONS[windowView.utcHour / 3],
        onChange: (value) =>
          setWindowView((prev) => ({
            ...prev,
            utcHour: WINDOW_VIEW_HOUR_OPTIONS.indexOf(value) * 3,
          })),
        options: WINDOW_VIEW_HOUR_OPTIONS,
      },
      maxLandmarkDistanceKm: {
        kind: "number",
        value: windowView.maxLandmarkDistanceKm,
        onChange: (value) =>
          setWindowView((prev) => ({
            ...prev,
            maxLandmarkDistanceKm: clampNumber(value, 0, 600),
          })),
        step: 25,
      },
      aurora: booleanControl(windowView.aurora, (value) =>
        setWindowView((prev) => ({ ...prev, aurora: value })),
      ),
      showLabels: booleanControl(windowView.showLabels, (value) =>
        setWindowView((prev) => ({ ...prev, showLabels: value })),
      ),
      showSightLines: booleanControl(windowView.showSightLines, (value) =>
        setWindowView((prev) => ({ ...prev, showSightLines: value })),
      ),
      panel: {
        kind: "select",
        value: windowView.panel,
        onChange: (value) =>
          setWindowView((prev) => ({
            ...prev,
            panel: value as WindowViewGuidePlayground["panel"],
          })),
        options: [
          "top-left",
          "top-right",
          "bottom-left",
          "bottom-right",
          "none",
        ],
      },
    };
  }, [windowView]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function EtopsLayerDocSection({ component }: { component: ComponentDoc }) {
  const [etops, setEtops] = useState<EtopsLayerPlayground>(DEFAULT_ETOPS);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "etops-layer", etops }),
    [etops],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      from: {
        kind: "select",
        value: etops.route,
        onChange: (value) =>
          setEtops((prev) => ({
            ...prev,
            route: value as EtopsLayerPlayground["route"],
          })),
        options: Object.keys(ETOPS_DOCS_ROUTES),
      },
      etopsMinutes: {
        kind: "select",
        value: String(etops.etopsMinutes),
        onChange: (value) =>
          setEtops((prev) => ({ ...prev, etopsMinutes: Number(value) })),
        options: ETOPS_MINUTE_OPTIONS,
      },
      speedKnots: {
        kind: "number",
        value: etops.speedKnots,
        onChange: (value) =>
          setEtops((prev) => ({
            ...prev,
            speedKnots: Math.round(clampNumber(value, 300, 520)),
          })),
        step: 10,
      },
      circles: {
        kind: "select",
        value: etops.circles,
        onChange: (value) =>
          setEtops((prev) => ({
            ...prev,
            circles: value as EtopsLayerPlayground["circles"],
          })),
        options: ["all", "route", "none"],
      },
      fillOpacity: {
        kind: "number",
        value: etops.fillOpacity,
        onChange: (value) =>
          setEtops((prev) => ({
            ...prev,
            fillOpacity: clampNumber(value, 0, 1),
          })),
        step: 0.02,
      },
      showAlternates: booleanControl(etops.showAlternates, (value) =>
        setEtops((prev) => ({ ...prev, showAlternates: value })),
      ),
      showLabels: {
        ...booleanControl(etops.showLabels, (value) =>
          setEtops((prev) => ({ ...prev, showLabels: value })),
        ),
        disabled: !etops.showAlternates,
      },
      interactive: booleanControl(etops.interactive, (value) =>
        setEtops((prev) => ({ ...prev, interactive: value })),
      ),
    };
  }, [etops]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
      mapCenter={ETOPS_DOCS_ROUTES[etops.route].center}
    />
  );
}

function AirspaceAvoidanceLayerDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  const [airspace, setAirspace] =
    useState<AirspaceAvoidanceLayerPlayground>(DEFAULT_AIRSPACE);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "airspace-avoidance-layer", airspace }),
    [airspace],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      from: {
        kind: "select",
        value: airspace.route,
        onChange: (value) =>
          setAirspace((prev) => ({
            ...prev,
            route: value as AirspaceAvoidanceLayerPlayground["route"],
          })),
        options: Object.keys(AIRSPACE_DOCS_ROUTES),
      },
      zones: {
        kind: "select",
        value: airspace.zoneSet,
        onChange: (value) =>
          setAirspace((prev) => ({ ...prev, zoneSet: value })),
        options: Object.keys(AIRSPACE_DOCS_ZONE_SETS),
      },
      marginKm: {
        kind: "number",
        value: airspace.marginKm,
        onChange: (value) =>
          setAirspace((prev) => ({
            ...prev,
            marginKm: Math.round(clampNumber(value, 0, 300)),
          })),
        step: 5,
      },
      zoneOpacity: {
        kind: "number",
        value: airspace.zoneOpacity,
        onChange: (value) =>
          setAirspace((prev) => ({
            ...prev,
            zoneOpacity: clampNumber(value, 0, 1),
          })),
        step: 0.02,
      },
      showGreatCircle: booleanControl(airspace.showGreatCircle, (value) =>
        setAirspace((prev) => ({ ...prev, showGreatCircle: value })),
      ),
      showZoneLabels: booleanControl(airspace.showZoneLabels, (value) =>
        setAirspace((prev) => ({ ...prev, showZoneLabels: value })),
      ),
      showWaypoints: booleanControl(airspace.showWaypoints, (value) =>
        setAirspace((prev) => ({ ...prev, showWaypoints: value })),
      ),
      showSummary: booleanControl(airspace.showSummary, (value) =>
        setAirspace((prev) => ({ ...prev, showSummary: value })),
      ),
    };
  }, [airspace]);

  const route = AIRSPACE_DOCS_ROUTES[airspace.route];
  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
      mapCenter={route.center}
      mapZoom={route.zoom}
    />
  );
}

function AircraftTrailDocSection({ component }: { component: ComponentDoc }) {
  const [trail, setTrail] = useState<AircraftTrailPlayground>(
    DEFAULT_AIRCRAFT_TRAIL,
  );
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "aircraft-trail", trail }),
    [trail],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      color: {
        kind: "color",
        value: trail.color,
        onChange: (value) => setTrail((prev) => ({ ...prev, color: value })),
        disabled: trail.altitudePalette !== "none",
      },
      altitudeColorStops: {
        kind: "select",
        value: trail.altitudePalette,
        onChange: (value) =>
          setTrail((prev) => ({
            ...prev,
            altitudePalette:
              value as AircraftTrailPlayground["altitudePalette"],
            startOpacity:
              value === "none" ? 0.04 : Math.max(0.42, prev.startOpacity),
          })),
        options: ["none", "aviation", "warm"],
      },
      width: {
        kind: "number",
        value: trail.width,
        onChange: (value) =>
          setTrail((prev) => ({
            ...prev,
            width: clampNumber(value, 0.5, 12),
          })),
        step: 0.25,
      },
      startOpacity: {
        kind: "number",
        value: trail.startOpacity,
        onChange: (value) =>
          setTrail((prev) => ({
            ...prev,
            startOpacity: clampNumber(value, 0, 1),
          })),
        step: 0.05,
      },
      endOpacity: {
        kind: "number",
        value: trail.endOpacity,
        onChange: (value) =>
          setTrail((prev) => ({
            ...prev,
            endOpacity: clampNumber(value, 0, 1),
          })),
        step: 0.05,
      },
      showGlow: booleanControl(trail.showGlow, (value) =>
        setTrail((prev) => ({ ...prev, showGlow: value })),
      ),
      showAircraft: booleanControl(trail.showAircraft, (value) =>
        setTrail((prev) => ({ ...prev, showAircraft: value })),
      ),
      iconSize: {
        kind: "number",
        value: trail.iconSize,
        onChange: (value) =>
          setTrail((prev) => ({
            ...prev,
            iconSize: clampNumber(value, 8, 64),
          })),
        step: 1,
      },
    };
  }, [trail]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightFlowDocSection({ component }: { component: ComponentDoc }) {
  const [flow, setFlow] = useState<FlightFlowPlayground>(DEFAULT_FLIGHT_FLOW);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-flow", flow }),
    [flow],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      color: {
        kind: "color",
        value: flow.color,
        onChange: (value) => setFlow((prev) => ({ ...prev, color: value })),
      },
      showRoutes: booleanControl(flow.showRoutes, (value) =>
        setFlow((prev) => ({ ...prev, showRoutes: value })),
      ),
      routeColor: {
        kind: "color",
        value: flow.routeColor,
        onChange: (value) =>
          setFlow((prev) => ({ ...prev, routeColor: value })),
        disabled: !flow.showRoutes,
      },
      routeOpacity: {
        kind: "number",
        value: flow.routeOpacity,
        onChange: (value) =>
          setFlow((prev) => ({
            ...prev,
            routeOpacity: clampNumber(value, 0, 1),
          })),
        step: 0.05,
        disabled: !flow.showRoutes,
      },
      routeWidth: {
        kind: "number",
        value: flow.routeWidth,
        onChange: (value) =>
          setFlow((prev) => ({
            ...prev,
            routeWidth: clampNumber(value, 0.25, 12),
          })),
        step: 0.1,
        disabled: !flow.showRoutes,
      },
      animate: booleanControl(flow.animate, (value) =>
        setFlow((prev) => ({ ...prev, animate: value })),
      ),
      aircraftCount: {
        kind: "number",
        value: flow.aircraftCount,
        onChange: (value) =>
          setFlow((prev) => ({
            ...prev,
            aircraftCount: Math.round(clampNumber(value, 1, 200)),
          })),
        step: 1,
      },
      aircraftSize: {
        kind: "number",
        value: flow.aircraftSize,
        onChange: (value) =>
          setFlow((prev) => ({
            ...prev,
            aircraftSize: clampNumber(value, 8, 48),
          })),
        step: 1,
      },
      duration: {
        kind: "number",
        value: flow.duration,
        onChange: (value) =>
          setFlow((prev) => ({
            ...prev,
            duration: Math.round(clampNumber(value, 250, 60000)),
          })),
        step: 250,
        disabled: !flow.animate,
      },
      npoints: {
        kind: "number",
        value: flow.npoints,
        onChange: (value) =>
          setFlow((prev) => ({
            ...prev,
            npoints: Math.round(clampNumber(value, 16, 500)),
          })),
        step: 10,
      },
    };
  }, [flow]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightTimeZonesDocSection({ component }: { component: ComponentDoc }) {
  const [timeZones, setTimeZones] =
    useState<FlightTimeZonesPlayground>(DEFAULT_TIME_ZONES);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-time-zones", timeZones }),
    [timeZones],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      from: {
        kind: "select",
        value: timeZones.route,
        onChange: (value) =>
          setTimeZones((prev) => ({ ...prev, route: value })),
        options: Object.keys(TIME_ZONE_DOCS_FLIGHTS),
      },
      departure: {
        kind: "select",
        value: timeZones.departure,
        onChange: (value) =>
          setTimeZones((prev) => ({ ...prev, departure: value })),
        options: TIME_ZONE_DEPARTURE_OPTIONS,
      },
      hour12: booleanControl(timeZones.hour12, (value) =>
        setTimeZones((prev) => ({ ...prev, hour12: value })),
      ),
    };
  }, [timeZones]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

function FlightAltitudeProfileDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  const [altitude, setAltitude] = useState<FlightAltitudeProfilePlayground>(
    DEFAULT_ALTITUDE_PROFILE,
  );
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({ id: "flight-altitude-profile", altitude }),
    [altitude],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      from: {
        kind: "select",
        value: altitude.route,
        onChange: (value) => setAltitude((prev) => ({ ...prev, route: value })),
        options: Object.keys(ALTITUDE_DOCS_ROUTES),
      },
      cruiseAltitudeFt: {
        kind: "select",
        value: String(altitude.cruiseAltitudeFt),
        onChange: (value) =>
          setAltitude((prev) => ({ ...prev, cruiseAltitudeFt: Number(value) })),
        options: ALTITUDE_CRUISE_OPTIONS,
      },
      units: {
        kind: "select",
        value: altitude.units,
        onChange: (value) =>
          setAltitude((prev) => ({
            ...prev,
            units: value as FlightAltitudeProfilePlayground["units"],
          })),
        options: ["ft", "m"],
      },
      terrain: booleanControl(altitude.terrain, (value) =>
        setAltitude((prev) => ({ ...prev, terrain: value })),
      ),
    };
  }, [altitude]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
      mapCenter={
        (
          ALTITUDE_DOCS_ROUTES[altitude.route] ??
          ALTITUDE_DOCS_ROUTES["KTM \u2192 PEK"]
        ).center
      }
    />
  );
}

function FlightChaseCameraDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  const [chaseCamera, setChaseCamera] =
    useState<FlightChaseCameraPlayground>(DEFAULT_CHASE_CAMERA);
  const previewArgs = useMemo<ComponentPreviewArgs>(
    () => ({
      id: "flight-chase-camera",
      chaseCamera,
      onModeChange: (mode) => setChaseCamera((prev) => ({ ...prev, mode })),
    }),
    [chaseCamera],
  );
  const snippet = useMemo(() => buildSnippet(previewArgs), [previewArgs]);
  const controls = useMemo((): ControlMap => {
    return {
      from: {
        kind: "select",
        value: chaseCamera.route,
        onChange: (value) =>
          setChaseCamera((prev) => ({ ...prev, route: value })),
        options: Object.keys(CHASE_CAMERA_DOCS_ROUTES),
      },
      mode: {
        kind: "select",
        value: chaseCamera.mode,
        onChange: (value) =>
          setChaseCamera((prev) => ({
            ...prev,
            mode: value as FlightChaseCameraPlayground["mode"],
          })),
        options: ["chase", "orbit", "forward"],
      },
      orbitSpeed: {
        kind: "number",
        value: chaseCamera.orbitSpeed,
        onChange: (value) =>
          setChaseCamera((prev) => ({
            ...prev,
            orbitSpeed: clampNumber(value, -60, 60),
          })),
        step: 2,
      },
      smoothing: {
        kind: "number",
        value: chaseCamera.smoothing,
        onChange: (value) =>
          setChaseCamera((prev) => ({
            ...prev,
            smoothing: clampNumber(value, 0, 3),
          })),
        step: 0.05,
      },
      showControls: booleanControl(chaseCamera.showControls, (value) =>
        setChaseCamera((prev) => ({ ...prev, showControls: value })),
      ),
    };
  }, [chaseCamera]);

  return (
    <DocSectionShell
      component={component}
      snippet={snippet}
      controls={controls}
      previewArgs={previewArgs}
    />
  );
}

export function ComponentDocSection({
  component,
}: {
  component: ComponentDoc;
}) {
  switch (component.id) {
    case "flight-airport":
      return <AirportDocSection component={component} />;
    case "flight-route":
      return <FlightRouteDocSection component={component} />;
    case "flight-routes":
      return <FlightRoutesDocSection component={component} />;
    case "flight-multi-route":
      return <FlightMultiRouteDocSection component={component} />;
    case "flight-tracker":
      return <FlightTrackerDocSection component={component} />;
    case "flight-route-label":
      return <FlightRouteLabelDocSection component={component} />;
    case "flight-network":
      return <FlightNetworkDocSection component={component} />;
    case "flight-range":
      return <FlightRangeDocSection component={component} />;
    case "day-night-terminator":
      return <DayNightTerminatorDocSection component={component} />;
    case "night-lights-layer":
      return <NightLightsLayerDocSection component={component} />;
    case "jet-stream-layer":
      return <JetStreamLayerDocSection component={component} />;
    case "window-view-guide":
      return <WindowViewGuideDocSection component={component} />;
    case "etops-layer":
      return <EtopsLayerDocSection component={component} />;
    case "airspace-avoidance-layer":
      return <AirspaceAvoidanceLayerDocSection component={component} />;
    case "flight-chase-camera":
      return <FlightChaseCameraDocSection component={component} />;
    case "flight-time-zones":
      return <FlightTimeZonesDocSection component={component} />;
    case "flight-altitude-profile":
      return <FlightAltitudeProfileDocSection component={component} />;
    case "aircraft-trail":
      return <AircraftTrailDocSection component={component} />;
    case "flight-flow":
      return <FlightFlowDocSection component={component} />;
    case "satellite-orbit":
      return <SatelliteOrbitDocSection component={component} />;
    case "satellite-orbits":
      return <SatelliteOrbitsDocSection component={component} />;
  }
}

/** "03 / 19 · Flight": the launch video's chapter line for a docs section. */
function ChapterEyebrow({ id }: { id: string }) {
  const satellite = satelliteComponentDocs.some((doc) => doc.id === id);
  const list = satellite ? satelliteComponentDocs : componentDocs;
  const index = list.findIndex((doc) => doc.id === id);
  if (index < 0) return <p className="section-kicker">Component</p>;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <p className="flex items-center gap-3 font-mono text-[11px] tracking-[0.18em] text-slate-500 uppercase">
      <span className="text-orange-700">{pad(index + 1)}</span>
      <span>/ {pad(list.length)}</span>
      <span aria-hidden="true">·</span>
      <span className="text-orange-700">
        {satellite ? "Satellite" : "Flight"} component
      </span>
    </p>
  );
}
