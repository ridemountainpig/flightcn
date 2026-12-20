export type PropDoc = {
  name: string;
  type: string;
  defaultValue: string;
  description: string;
};

export type ComponentDoc = {
  id:
    | "flight-airport"
    | "flight-route"
    | "flight-routes"
    | "flight-multi-route"
    | "flight-tracker"
    | "flight-route-label"
    | "flight-network"
    | "flight-range"
    | "day-night-terminator"
    | "jet-stream-layer"
    | "night-lights-layer"
    | "window-view-guide"
    | "etops-layer"
    | "airspace-avoidance-layer"
    | "aircraft-trail"
    | "flight-flow"
    | "flight-chase-camera"
    | "flight-time-zones"
    | "flight-altitude-profile"
    | "satellite-orbit"
    | "satellite-orbits";
  name: string;
  description: string;
  snippet: string;
  mapCenter: [number, number];
  mapZoom: number;
  projection?: { type: "globe" };
  /** Repeat the world so routes across the date line stay continuous */
  renderWorldCopies?: boolean;
  props: readonly PropDoc[];
  extra?: {
    title: string;
    props: readonly PropDoc[];
  }[];
};

const flightRouteSunEventsConfigProps = [
  {
    name: "departure",
    type: "Date | string | number",
    defaultValue: "-",
    description: "Departure time: a Date, ISO string, or Unix milliseconds",
  },
  {
    name: "durationMinutes",
    type: "number",
    defaultValue: "estimated from distance",
    description: "Time in the air, in minutes",
  },
  {
    name: "horizon",
    type: "number",
    defaultValue: "-0.833",
    description:
      "Sun elevation in degrees that counts as the horizon; about -4 matches cruising altitude",
  },
  {
    name: "showLabel",
    type: "boolean",
    defaultValue: "true",
    description:
      "Label each marker with the event, time after takeoff, and window side",
  },
  {
    name: "labelClassName",
    type: "string",
    defaultValue: "-",
    description: "Additional CSS classes for the event label",
  },
  {
    name: "onEventsChange",
    type: "(events: SunEvent[]) => void",
    defaultValue: "-",
    description: "Called with the computed sunrise and sunset events",
  },
] as const satisfies readonly PropDoc[];

const flightRouteWindsAloftConfigProps = [
  {
    name: "time",
    type: "Date | string | number",
    defaultValue: "now",
    description: "Forecast moment to read the wind for",
  },
  {
    name: "pressureLevel",
    type: "200 | 250 | 300",
    defaultValue: "250",
    description: "Pressure level in hPa; 250 is the core of the jet stream",
  },
  {
    name: "cruiseTas",
    type: "number",
    defaultValue: "480",
    description: "Cruise true airspeed in knots that the times assume",
  },
  {
    name: "samples",
    type: "number",
    defaultValue: "10",
    description: "Points sampled along the route",
  },
  {
    name: "onWindsChange",
    type: "(winds: RouteWindComparison) => void",
    defaultValue: "-",
    description:
      "Called with the outbound and return tailwind, headwind and times",
  },
] as const satisfies readonly PropDoc[];

const flightRouteAnimateConfigProps = [
  {
    name: "duration",
    type: "number",
    defaultValue: "4000",
    description: "Animation duration in milliseconds",
  },
  {
    name: "progress",
    type: "number",
    defaultValue: "-",
    description:
      "Controlled progress from 0 to 1; disables the internal animation timer",
  },
  {
    name: "loop",
    type: "boolean",
    defaultValue: "true",
    description: "Restart after completing the route",
  },
  {
    name: "roundTrip",
    type: "boolean",
    defaultValue: "false",
    description: "Fly back to the origin within the same animation cycle",
  },
  {
    name: "icon",
    type: "ReactNode",
    defaultValue: "built-in plane",
    description: "Custom aircraft icon; design it pointing up for alignment",
  },
  {
    name: "iconClassName",
    type: "string",
    defaultValue: "-",
    description: "Additional classes for the aircraft icon wrapper",
  },
  {
    name: "iconSize",
    type: "number",
    defaultValue: "24",
    description: "Aircraft icon size in pixels",
  },
  {
    name: "onProgress",
    type: "(progress: number) => void",
    defaultValue: "-",
    description:
      "Callback fired on each animation frame with progress from 0 to 1",
  },
  {
    name: "onComplete",
    type: "() => void",
    defaultValue: "-",
    description: "Callback fired after one animation cycle completes",
  },
] satisfies readonly PropDoc[];

export const componentDocs: readonly ComponentDoc[] = [
  {
    id: "flight-airport",
    name: "FlightAirport",
    description:
      "Renders a single airport marker with optional labels, custom marker UI, and click callbacks.",
    snippet: `<Map center={[128, 29]} zoom={2.35}>
  <FlightAirport code="TPE" showLabel />
  <FlightAirport code="HND" showLabel />
  <FlightAirport code="ICN" showLabel />
</Map>`,
    mapCenter: [128, 29],
    mapZoom: 2.35,
    props: [
      {
        name: "code",
        type: "string",
        defaultValue: "-",
        description: "IATA code; use this or a longitude/latitude pair",
      },
      {
        name: "longitude",
        type: "number",
        defaultValue: "-",
        description: "Custom marker longitude; must be used with latitude",
      },
      {
        name: "latitude",
        type: "number",
        defaultValue: "-",
        description: "Custom marker latitude; must be used with longitude",
      },
      {
        name: "name",
        type: "string",
        defaultValue: "-",
        description: "Override display name",
      },
      {
        name: "showLabel",
        type: "boolean",
        defaultValue: "false",
        description: "Whether to show the airport label",
      },
      {
        name: "labelPosition",
        type: '"top" | "bottom"',
        defaultValue: '"top"',
        description: "Label position",
      },
      {
        name: "labelClassName",
        type: "string",
        defaultValue: "-",
        description: "Additional classes for the airport label",
      },
      {
        name: "className",
        type: "string",
        defaultValue: "-",
        description: "Additional classes for the marker container",
      },
      {
        name: "markerContent",
        type: "ReactNode",
        defaultValue: "theme-aware dot",
        description: "Custom marker content",
      },
      {
        name: "onClick",
        type: "(airport) => void",
        defaultValue: "-",
        description:
          "Click callback; receives airport info or custom coordinates",
      },
      {
        name: "dedupeKey",
        type: "string",
        defaultValue: "-",
        description:
          "Shared key used to suppress duplicate markers for the same airport",
      },
      {
        name: "children",
        type: "ReactNode",
        defaultValue: "-",
        description: "Popup content shown when the marker is clicked",
      },
    ],
  },
  {
    id: "flight-route",
    name: "FlightRoute",
    description:
      "Renders a single route with built-in hover details, animation options, and route style controls.",
    snippet: `<Map center={[122, 26]} zoom={2.15}>
  <FlightRoute
    from="TPE"
    to="HND"
    showAirports
    showLabel
    hoverEffect
    tripType="round-trip"
  />
</Map>`,
    mapCenter: [122, 26],
    mapZoom: 2.15,
    props: [
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description: "Origin airport reference",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Destination airport reference",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the route map layer",
      },
      {
        name: "color",
        type: "string",
        defaultValue: "-",
        description:
          "Route color; when omitted, uses a theme-aware contrast stroke (light/dark)",
      },
      {
        name: "width",
        type: "number",
        defaultValue: "2",
        description: "Line width",
      },
      {
        name: "opacity",
        type: "number",
        defaultValue: "0.7",
        description: "Line opacity",
      },
      {
        name: "lineStyle",
        type: '"solid" | "dash" | "dot"',
        defaultValue: '"solid"',
        description: "Route line style",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "100",
        description: "Great-circle route sampling density",
      },
      {
        name: "showAirports",
        type: "boolean",
        defaultValue: "false",
        description: "Whether to auto-render origin and destination airports",
      },
      {
        name: "showLabel",
        type: "boolean",
        defaultValue: "false",
        description: "Whether to show airport labels",
      },
      {
        name: "labelClassName",
        type: "string",
        defaultValue: "-",
        description: "Additional classes for auto-rendered airport labels",
      },
      {
        name: "markerContent",
        type: "ReactNode",
        defaultValue: "theme-aware dot",
        description: "Custom marker content for auto-rendered airports",
      },
      {
        name: "onClick",
        type: "() => void",
        defaultValue: "-",
        description: "Click callback",
      },
      {
        name: "onMouseEnter",
        type: "() => void",
        defaultValue: "-",
        description: "Callback fired when the pointer enters the route",
      },
      {
        name: "onMouseLeave",
        type: "() => void",
        defaultValue: "-",
        description: "Callback fired when the pointer leaves the route",
      },
      {
        name: "interactive",
        type: "boolean",
        defaultValue: "true",
        description: "Enable route pointer events and callbacks",
      },
      {
        name: "animate",
        type: "boolean | FlightRouteAnimateConfig",
        defaultValue: "false",
        description: "Enable plane animation",
      },
      {
        name: "hoverEffect",
        type: "boolean",
        defaultValue: "true",
        description: "Enable hover highlight and route tooltip",
      },
      {
        name: "tripType",
        type: '"one-way" | "round-trip"',
        defaultValue: '"one-way"',
        description: "Trip type",
      },
      {
        name: "sunEvents",
        type: "FlightRouteSunEventsConfig",
        defaultValue: "-",
        description: "Mark where the flight sees the sun rise or set",
      },
      {
        name: "windsAloft",
        type: "boolean | FlightRouteWindsAloftConfig",
        defaultValue: "-",
        description:
          "Fetch the 250 hPa wind along the route and show the outbound and return tailwind or headwind, with the time difference, in the tooltip",
      },
    ],
    extra: [
      {
        title: "FlightRouteAnimateConfig",
        props: flightRouteAnimateConfigProps,
      },
      {
        title: "FlightRouteSunEventsConfig",
        props: flightRouteSunEventsConfigProps,
      },
      {
        title: "FlightRouteWindsAloftConfig",
        props: flightRouteWindsAloftConfigProps,
      },
    ],
  },
  {
    id: "flight-routes",
    name: "FlightRoutes",
    description:
      "Renders multiple routes in batch with shared defaults and per-route overrides.",
    snippet: `<Map center={[118, 18]} zoom={2.05}>
  <FlightRoutes
    routes={[
      { from: "TPE", to: "HND", tripType: "round-trip" },
      { from: "TPE", to: "SIN" },
      { from: "TPE", to: "BKK" },
    ]}
    showAirports
    showLabel
  />
</Map>`,
    mapCenter: [118, 18],
    mapZoom: 2.05,
    props: [
      {
        name: "routes",
        type: "readonly FlightRouteData[]",
        defaultValue: "-",
        description: "Route data array",
      },
      {
        name: "color",
        type: "string",
        defaultValue: "-",
        description:
          "Default route color; when omitted, uses a theme-aware contrast stroke",
      },
      {
        name: "width",
        type: "number",
        defaultValue: "2",
        description: "Default line width",
      },
      {
        name: "opacity",
        type: "number",
        defaultValue: "0.7",
        description: "Default line opacity",
      },
      {
        name: "lineStyle",
        type: '"solid" | "dash" | "dot"',
        defaultValue: '"solid"',
        description: "Default route line style",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "100",
        description: "Great-circle sampling density for each route",
      },
      {
        name: "showAirports",
        type: "boolean",
        defaultValue: "false",
        description: "Whether to render endpoint airports",
      },
      {
        name: "showLabel",
        type: "boolean",
        defaultValue: "false",
        description: "Whether to show airport labels",
      },
      {
        name: "labelClassName",
        type: "string",
        defaultValue: "-",
        description: "Additional classes for auto-rendered airport labels",
      },
      {
        name: "markerContent",
        type: "ReactNode",
        defaultValue: "theme-aware dot",
        description: "Custom marker content for auto-rendered airports",
      },
      {
        name: "interactive",
        type: "boolean",
        defaultValue: "true",
        description: "Default pointer interaction setting for all routes",
      },
      {
        name: "hoverEffect",
        type: "boolean",
        defaultValue: "true",
        description: "Default hover behavior",
      },
      {
        name: "tripType",
        type: '"one-way" | "round-trip"',
        defaultValue: '"one-way"',
        description: "Default trip type",
      },
      {
        name: "onClick",
        type: "(routeIndex, route) => void",
        defaultValue: "-",
        description: "Shared click callback",
      },
      {
        name: "onMouseEnter",
        type: "(routeIndex, route) => void",
        defaultValue: "-",
        description: "Shared pointer-enter callback",
      },
      {
        name: "onMouseLeave",
        type: "(routeIndex, route) => void",
        defaultValue: "-",
        description: "Shared pointer-leave callback",
      },
      {
        name: "animate",
        type: "boolean | FlightRouteAnimateConfig",
        defaultValue: "false",
        description: "Global animation setting",
      },
    ],
    extra: [
      {
        title: "FlightRouteData",
        props: [
          {
            name: "from",
            type: "AirportRef",
            defaultValue: "-",
            description: "Origin airport reference",
          },
          {
            name: "to",
            type: "AirportRef",
            defaultValue: "-",
            description: "Destination airport reference",
          },
          {
            name: "color",
            type: "string",
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route color override",
          },
          {
            name: "width",
            type: "number",
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route width override",
          },
          {
            name: "opacity",
            type: "number",
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route opacity override",
          },
          {
            name: "lineStyle",
            type: '"solid" | "dash" | "dot"',
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route style override",
          },
          {
            name: "hoverEffect",
            type: "boolean",
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route hover override",
          },
          {
            name: "tripType",
            type: '"one-way" | "round-trip"',
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route trip type override",
          },
          {
            name: "onClick",
            type: "() => void",
            defaultValue: "-",
            description: "Per-route click callback",
          },
          {
            name: "onMouseEnter",
            type: "() => void",
            defaultValue: "-",
            description: "Per-route pointer-enter callback",
          },
          {
            name: "onMouseLeave",
            type: "() => void",
            defaultValue: "-",
            description: "Per-route pointer-leave callback",
          },
          {
            name: "interactive",
            type: "boolean",
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route interaction override",
          },
          {
            name: "animate",
            type: "boolean | FlightRouteAnimateConfig",
            defaultValue: "inherits from FlightRoutes",
            description: "Per-route animation override",
          },
        ],
      },
      {
        title: "FlightRouteAnimateConfig",
        props: flightRouteAnimateConfigProps,
      },
    ],
  },
  {
    id: "flight-multi-route",
    name: "FlightMultiRoute",
    description:
      "Renders connecting multi-leg routes from ordered waypoints, ideal for itinerary visualization.",
    snippet: `<Map center={[28, 28]} zoom={1.2}>
  <FlightMultiRoute
    waypoints={["TPE", "DXB", "ZRH", "JFK"]}
    showAirports
    showLabel
  />
</Map>`,
    mapCenter: [28, 28],
    mapZoom: 1.2,
    props: [
      {
        name: "waypoints",
        type: "readonly AirportRef[]",
        defaultValue: "-",
        description: "At least 2 airport refs; each pair forms one route leg",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier prefix for the route map layers",
      },
      {
        name: "color",
        type: "string",
        defaultValue: "-",
        description:
          "Route color; when omitted, uses a theme-aware contrast stroke",
      },
      {
        name: "width",
        type: "number",
        defaultValue: "2",
        description: "Line width",
      },
      {
        name: "opacity",
        type: "number",
        defaultValue: "0.7",
        description: "Line opacity",
      },
      {
        name: "lineStyle",
        type: '"solid" | "dash" | "dot"',
        defaultValue: '"solid"',
        description: "Route line style",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "100",
        description: "Great-circle sampling density for each route leg",
      },
      {
        name: "showAirports",
        type: "boolean",
        defaultValue: "false",
        description: "Whether to render waypoint airports",
      },
      {
        name: "showLabel",
        type: "boolean",
        defaultValue: "false",
        description: "Whether to show airport labels",
      },
      {
        name: "labelClassName",
        type: "string",
        defaultValue: "-",
        description: "Additional classes for auto-rendered airport labels",
      },
      {
        name: "markerContent",
        type: "ReactNode",
        defaultValue: "theme-aware dot",
        description: "Default marker content for start/end airports",
      },
      {
        name: "stopoverMarkerContent",
        type: "ReactNode",
        defaultValue: "uses endpoint marker style",
        description: "Custom marker content for stopover airports",
      },
      {
        name: "onLegClick",
        type: "(legIndex: number) => void",
        defaultValue: "-",
        description: "Callback when a route leg is clicked",
      },
      {
        name: "interactive",
        type: "boolean",
        defaultValue: "true",
        description: "Enable route-leg pointer events and callbacks",
      },
      {
        name: "animate",
        type: "boolean | FlightRouteAnimateConfig",
        defaultValue: "false",
        description: "Enable multi-leg animation",
      },
      {
        name: "hoverEffect",
        type: "boolean",
        defaultValue: "true",
        description: "Enable hover highlight and route tooltip",
      },
      {
        name: "tripType",
        type: '"one-way" | "round-trip"',
        defaultValue: '"one-way"',
        description: "Trip type shown in hover details",
      },
    ],
    extra: [
      {
        title: "FlightRouteAnimateConfig",
        props: flightRouteAnimateConfigProps,
      },
    ],
  },
  {
    id: "flight-route-label",
    name: "FlightRouteLabel",
    description:
      "Places a fixed annotation on a route or pairs it with an aircraft so the label follows the flight while remaining readable.",
    snippet: `<Map center={[122, 26]} zoom={2.15}>
  <FlightRoute from="TPE" to="HND" showAirports />
  <FlightRouteLabel
    from="TPE"
    to="HND"
    mode="aircraft"
    position={0.08}
    labelPosition="right"
    animate={{ duration: 7200, loop: true }}
  >
    BR 198 · 42 min
  </FlightRouteLabel>
</Map>`,
    mapCenter: [122, 26],
    mapZoom: 2.15,
    props: [
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description: "Route origin",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Route destination",
      },
      {
        name: "children",
        type: "ReactNode",
        defaultValue: "-",
        description: "Label content",
      },
      {
        name: "mode",
        type: '"route" | "aircraft"',
        defaultValue: '"route"',
        description: "Fixed route annotation or aircraft-following label",
      },
      {
        name: "position",
        type: "number",
        defaultValue: "0.5",
        description: "Route position or static aircraft progress from 0 to 1",
      },
      {
        name: "rotate",
        type: "boolean",
        defaultValue: "false",
        description: "Align a fixed route label to the route heading",
      },
      {
        name: "offset",
        type: "[number, number]",
        defaultValue: "[0, 0]",
        description: "Pixel offset from the route",
      },
      {
        name: "size",
        type: '"sm" | "md" | "lg"',
        defaultValue: '"md"',
        description: "Label type scale and spacing preset",
      },
      {
        name: "labelPosition",
        type: '"top" | "right" | "bottom" | "left"',
        defaultValue: '"right"',
        description: "Label placement around the aircraft",
      },
      {
        name: "animate",
        type: "boolean | FlightRouteLabelAnimateConfig",
        defaultValue: "false",
        description: "Animate the aircraft and attached label along the route",
      },
      {
        name: "icon",
        type: "ReactNode",
        defaultValue: "built-in plane",
        description: "Custom aircraft icon in aircraft mode",
      },
      {
        name: "iconSize",
        type: "number",
        defaultValue: "22",
        description: "Aircraft icon size in pixels",
      },
      {
        name: "className",
        type: "string",
        defaultValue: "-",
        description: "Additional label classes",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "100",
        description: "Great-circle route sampling density",
      },
    ],
    extra: [
      {
        title: "FlightRouteLabelAnimateConfig",
        props: [
          {
            name: "duration",
            type: "number",
            defaultValue: "7200",
            description: "Milliseconds for a complete route traversal",
          },
          {
            name: "loop",
            type: "boolean",
            defaultValue: "true",
            description: "Restart after reaching the destination",
          },
        ],
      },
    ],
  },
  {
    id: "flight-tracker",
    name: "FlightTracker",
    description:
      "Tracks one flight along a great-circle route with completed and remaining path segments, heading-aware aircraft UI, progress, and optional operational details.",
    snippet: `<Map center={[66, 38]} zoom={1.2}>
  <FlightTracker
    from="TPE"
    to="LHR"
    progress={0.58}
    altitude={36000}
    speed={486}
  >
    <span className="flex items-center gap-2">
      <span>CI 081</span>
      <span className="text-emerald-600">En route</span>
    </span>
  </FlightTracker>
</Map>`,
    mapCenter: [66, 38],
    mapZoom: 1.2,
    props: [
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description: "Origin airport or coordinate",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Destination airport or coordinate",
      },
      {
        name: "progress",
        type: "number",
        defaultValue: "-",
        description: "Controlled progress from 0 to 1",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the tracker map layers",
      },
      {
        name: "completedColor",
        type: "string",
        defaultValue: '"#0f172a"',
        description: "Completed path color",
      },
      {
        name: "remainingColor",
        type: "string",
        defaultValue: '"#94a3b8"',
        description: "Remaining path color",
      },
      {
        name: "width",
        type: "number",
        defaultValue: "3",
        description: "Completed and remaining route width",
      },
      {
        name: "showAirports",
        type: "boolean",
        defaultValue: "true",
        description: "Render origin and destination markers",
      },
      {
        name: "showLabel",
        type: "boolean",
        defaultValue: "true",
        description: "Show labels on endpoint markers",
      },
      {
        name: "children",
        type: "ReactNode",
        defaultValue: "route codes",
        description: "Custom content shown in the info card beside progress",
      },
      {
        name: "altitude",
        type: "number",
        defaultValue: "-",
        description: "Altitude in feet",
      },
      {
        name: "speed",
        type: "number",
        defaultValue: "-",
        description: "Speed in knots",
      },
      {
        name: "showInfo",
        type: "boolean",
        defaultValue: "true",
        description: "Whether to show the aircraft info card",
      },
      {
        name: "icon",
        type: "ReactNode",
        defaultValue: "built-in plane",
        description: "Custom aircraft icon",
      },
      {
        name: "iconSize",
        type: "number",
        defaultValue: "26",
        description: "Aircraft icon size in pixels",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "140",
        description: "Great-circle route sampling density",
      },
    ],
  },
  {
    id: "aircraft-trail",
    name: "AircraftTrail",
    description:
      "Plots observed positions as a fading trail with a current-aircraft marker and smooth altitude-based route colors.",
    snippet: `<Map center={[130.5, 30.2]} zoom={3.15}>
  <AircraftTrail
    positions={[
      { longitude: 139.78, latitude: 35.55, altitude: 200 },
      { longitude: 135.4, latitude: 32.95, altitude: 23600 },
      { longitude: 129.5, latitude: 30.25, altitude: 39000 },
      { longitude: 127.95, latitude: 28.85, altitude: 35000 },
      { longitude: 126.9, latitude: 27.45, altitude: 27000 },
    ]}
    altitudeColorStops={[
      { altitude: 0, color: "#22c55e" },
      { altitude: 10000, color: "#06b6d4" },
      { altitude: 24000, color: "#2563eb" },
      { altitude: 39000, color: "#7c3aed" },
    ]}
    startOpacity={0.42}
  />
</Map>`,
    mapCenter: [130.5, 30.2],
    mapZoom: 3.15,
    props: [
      {
        name: "positions",
        type: "readonly AircraftTrailPosition[]",
        defaultValue: "-",
        description: "Ordered historical positions",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Destination for an automatic dashed continuation",
      },
      {
        name: "plannedPositions",
        type: "readonly AircraftTrailPosition[]",
        defaultValue: "-",
        description:
          "Explicit future route points; takes precedence over the destination arc",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the trail map layers",
      },
      {
        name: "color",
        type: "string",
        defaultValue: '"#0f172a"',
        description:
          "Single-color trail fallback used when altitudeColorStops is omitted",
      },
      {
        name: "altitudeColorStops",
        type: "readonly AircraftTrailAltitudeColorStop[]",
        defaultValue: "-",
        description:
          "Altitude-to-color scale with smooth transitions along the recorded path",
      },
      {
        name: "width",
        type: "number",
        defaultValue: "2.5",
        description: "Trail width",
      },
      {
        name: "startOpacity",
        type: "number",
        defaultValue: "0.04",
        description: "Oldest trail opacity",
      },
      {
        name: "endOpacity",
        type: "number",
        defaultValue: "1",
        description: "Recent trail opacity",
      },
      {
        name: "showGlow",
        type: "boolean",
        defaultValue: "true",
        description: "Render a soft halo beneath the recorded path",
      },
      {
        name: "showAircraft",
        type: "boolean",
        defaultValue: "true",
        description: "Show aircraft at latest position",
      },
      {
        name: "icon",
        type: "ReactNode",
        defaultValue: "built-in plane",
        description: "Custom aircraft icon",
      },
      {
        name: "iconSize",
        type: "number",
        defaultValue: "24",
        description: "Current aircraft icon size in pixels",
      },
      {
        name: "plannedColor",
        type: "string",
        defaultValue: "trail color",
        description: "Dashed continuation color",
      },
      {
        name: "plannedWidth",
        type: "number",
        defaultValue: "82% of trail width",
        description: "Dashed continuation width",
      },
      {
        name: "plannedOpacity",
        type: "number",
        defaultValue: "0.62",
        description: "Dashed continuation opacity",
      },
      {
        name: "plannedDashArray",
        type: "readonly [number, number]",
        defaultValue: "[2, 2]",
        description: "Dash and gap lengths for the continuation",
      },
      {
        name: "plannedCurvature",
        type: "number",
        defaultValue: "0.14",
        description:
          "Automatic destination route bend; use 0 for a great-circle path or a negative value to bend the opposite way",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "72",
        description: "Generated destination arc sampling density",
      },
    ],
    extra: [
      {
        title: "AircraftTrailPosition",
        props: [
          {
            name: "longitude",
            type: "number",
            defaultValue: "-",
            description: "Recorded longitude",
          },
          {
            name: "latitude",
            type: "number",
            defaultValue: "-",
            description: "Recorded latitude",
          },
          {
            name: "timestamp",
            type: "number | string",
            defaultValue: "-",
            description: "Optional observation time",
          },
          {
            name: "altitude",
            type: "number",
            defaultValue: "-",
            description: "Altitude used by the color scale, typically feet",
          },
        ],
      },
      {
        title: "AircraftTrailAltitudeColorStop",
        props: [
          {
            name: "altitude",
            type: "number",
            defaultValue: "-",
            description: "Altitude threshold in the same unit as each position",
          },
          {
            name: "color",
            type: "string",
            defaultValue: "-",
            description: "Color at this altitude threshold",
          },
        ],
      },
    ],
  },
  {
    id: "flight-network",
    name: "FlightNetwork",
    description:
      "Renders a weighted airport network and highlights linked routes when an airport is hovered or selected.",
    snippet: `<Map center={[121, 23]} zoom={1.9}>
  <FlightNetwork
    routes={[
      { from: "TPE", to: "HND", value: 18 },
      { from: "TPE", to: "SIN", value: 11 },
      { from: "TPE", to: "BKK", value: 8 },
    ]}
  />
</Map>`,
    mapCenter: [121, 23],
    mapZoom: 1.9,
    props: [
      {
        name: "routes",
        type: "readonly FlightNetworkRoute[]",
        defaultValue: "-",
        description:
          "Origin/destination routes whose relative values scale route width and connected airport node size",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the network map layers",
      },
      {
        name: "color",
        type: "string",
        defaultValue: '"#64748b"',
        description: "Inactive route and node color",
      },
      {
        name: "highlightColor",
        type: "string",
        defaultValue: '"#0f172a"',
        description: "Focused route and node color",
      },
      {
        name: "minRouteWidth",
        type: "number",
        defaultValue: "0.75",
        description: "Route width used at zero weight",
      },
      {
        name: "maxRouteWidth",
        type: "number",
        defaultValue: "2.75",
        description: "Route width used by the highest-weight route",
      },
      {
        name: "minNodeSize",
        type: "number",
        defaultValue: "3",
        description: "Airport node radius used at zero total connected weight",
      },
      {
        name: "maxNodeSize",
        type: "number",
        defaultValue: "7.5",
        description:
          "Airport node radius used by the highest total connected weight",
      },
      {
        name: "showLabels",
        type: "boolean",
        defaultValue: "true",
        description: "Show airport labels",
      },
      {
        name: "selectedAirport",
        type: "string | null",
        defaultValue: "null",
        description:
          "Airport label to focus; connected routes are highlighted and others fade",
      },
      {
        name: "onAirportSelect",
        type: "(airport: string | null) => void",
        defaultValue: "-",
        description: "Callback fired when an airport node is clicked",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "100",
        description: "Great-circle route sampling density",
      },
    ],
    extra: [
      {
        title: "FlightNetworkRoute",
        props: [
          {
            name: "from",
            type: "AirportRef",
            defaultValue: "-",
            description: "Route origin as an IATA code or coordinate pair",
          },
          {
            name: "to",
            type: "AirportRef",
            defaultValue: "-",
            description: "Route destination as an IATA code or coordinate pair",
          },
          {
            name: "value",
            type: "number",
            defaultValue: "1",
            description:
              "Relative non-negative weight; increases route width and contributes to both connected node sizes",
          },
        ],
      },
    ],
  },
  {
    id: "flight-range",
    name: "FlightRange",
    description:
      "Draws true geodesic range bands in kilometres. Large ranges naturally distort in Mercator, so use globe projection when geographic shape matters.",
    snippet: `<Map projection={{ type: "globe" }} center={[121, 24]} zoom={1.9}>
  <FlightRange
    origin="TPE"
    ranges={[
      { distance: 800, color: "#bfdbfe", opacity: 0.08 },
      { distance: 1800, color: "#60a5fa", opacity: 0.055 },
      { distance: 3200, color: "#2563eb", opacity: 0.035 },
    ]}
  />
</Map>`,
    mapCenter: [121, 24],
    mapZoom: 1.9,
    projection: { type: "globe" },
    props: [
      {
        name: "origin",
        type: "AirportRef",
        defaultValue: "-",
        description: "Range centre",
      },
      {
        name: "ranges",
        type: "readonly FlightRangeBand[]",
        defaultValue: "-",
        description: "Distance bands in kilometres",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the range map layers",
      },
      {
        name: "outlineWidth",
        type: "number",
        defaultValue: "1.5",
        description: "Band outline width",
      },
      {
        name: "showOrigin",
        type: "boolean",
        defaultValue: "true",
        description: "Render the origin marker",
      },
      {
        name: "showLabel",
        type: "boolean",
        defaultValue: "true",
        description: "Show the origin label",
      },
      {
        name: "steps",
        type: "number",
        defaultValue: "128",
        description: "Geodesic polygon sampling density",
      },
    ],
    extra: [
      {
        title: "FlightRangeBand",
        props: [
          {
            name: "distance",
            type: "number",
            defaultValue: "-",
            description: "Range radius in kilometres",
          },
          {
            name: "color",
            type: "string",
            defaultValue: "palette by band order",
            description: "Fill and outline color for this band",
          },
          {
            name: "opacity",
            type: "number",
            defaultValue: "0.065",
            description: "Fill opacity for this band",
          },
        ],
      },
    ],
  },
  {
    id: "day-night-terminator",
    name: "DayNightTerminator",
    description:
      "Shades the night side of the Earth for any moment, with twilight bands and the subsolar point. Pair it with FlightRoute's sunEvents to show where a flight meets sunrise or sunset.",
    snippet: `<Map center={[20, 20]} zoom={1.2}>
  <DayNightTerminator time="2026-12-17T22:00:00Z" />
</Map>`,
    mapCenter: [20, 20],
    mapZoom: 1.2,
    props: [
      {
        name: "time",
        type: "Date | string | number",
        defaultValue: "current time",
        description: "Moment to draw; when omitted the layer follows the clock",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the terminator map layers",
      },
      {
        name: "color",
        type: "string",
        defaultValue: '"#0b1533"',
        description: "Night shade color",
      },
      {
        name: "opacity",
        type: "number",
        defaultValue: "0.32",
        description: "Opacity of the darkest part of the night",
      },
      {
        name: "twilight",
        type: "boolean",
        defaultValue: "true",
        description: "Shade civil, nautical and astronomical twilight as bands",
      },
      {
        name: "showLine",
        type: "boolean",
        defaultValue: "true",
        description: "Draw the day/night line",
      },
      {
        name: "showSun",
        type: "boolean",
        defaultValue: "true",
        description: "Mark the point where the sun is directly overhead",
      },
      {
        name: "refreshInterval",
        type: "number",
        defaultValue: "60000",
        description: "Refresh interval in ms when time is omitted",
      },
    ],
  },
  {
    id: "night-lights-layer",
    name: "NightLightsLayer",
    description:
      "Lights up the world's cities wherever the sun is down, from NASA's Black Marble imagery (public GIBS tiles, no API key), fading them in through twilight. Render it after DayNightTerminator so the lights glow on the night shade.",
    snippet: `<Map center={[60, 30]} zoom={1.3}>
  <DayNightTerminator time="2026-12-17T21:00:00Z" opacity={0.6} />
  <NightLightsLayer time="2026-12-17T21:00:00Z" />
</Map>`,
    mapCenter: [60, 30],
    mapZoom: 1.3,
    props: [
      {
        name: "time",
        type: "Date | string | number",
        defaultValue: "current time",
        description: "Moment to draw; when omitted the layer follows the clock",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the night-lights map layer",
      },
      {
        name: "tiles",
        type: "string",
        defaultValue: "NIGHT_LIGHTS_TILES",
        description:
          "Web Mercator night-lights tile URL with {z}, {x} and {y}; the server must allow CORS. Default: NASA VIIRS Black Marble on GIBS",
      },
      {
        name: "detail",
        type: "number",
        defaultValue: "3",
        description:
          "Tile zoom the imagery is read at, 1 to 4; each step is twice as sharp and four times the tiles",
      },
      {
        name: "color",
        type: "string",
        defaultValue: '"#ffd27a"',
        description: "Color of the lights",
      },
      {
        name: "opacity",
        type: "number",
        defaultValue: "0.95",
        description: "Opacity of the brightest lights",
      },
      {
        name: "threshold",
        type: "number",
        defaultValue: "0.18",
        description:
          "Brightness, 0 to 1, below which the imagery counts as dark ground",
      },
      {
        name: "twilight",
        type: "boolean",
        defaultValue: "true",
        description:
          "Fade the lights in through civil and nautical twilight; false switches them on at sunset",
      },
      {
        name: "refreshInterval",
        type: "number",
        defaultValue: "60000",
        description: "Refresh interval in ms when time is omitted",
      },
      {
        name: "onLoad",
        type: "() => void",
        defaultValue: "-",
        description: "Called once the imagery is loaded and first drawn",
      },
      {
        name: "onError",
        type: "(error: Error) => void",
        defaultValue: "-",
        description: "Called when none of the tiles can be loaded",
      },
    ],
  },
  {
    id: "jet-stream-layer",
    name: "JetStreamLayer",
    description:
      "Draws the jet-stream-level wind from Open-Meteo's public GFS forecast, with no API key: speed shading plus streamlines that drift with the wind. Pair it with FlightRoute's windsAloft to show why the eastbound leg is faster.",
    snippet: `<Map center={[175, 35]} zoom={1.8}>
  <JetStreamLayer bounds={[100, 0, 250, 65]} />
  <FlightRoute from="TPE" to="SFO" tripType="round-trip" windsAloft />
</Map>`,
    mapCenter: [175, 35],
    mapZoom: 1.8,
    props: [
      {
        name: "bounds",
        type: "[west, south, east, north]",
        defaultValue: "whole world",
        description:
          "Area to fetch, in degrees; east may pass 180 to cross the date line",
      },
      {
        name: "time",
        type: "Date | string | number",
        defaultValue: "now",
        description: "Forecast moment; the layer reads the nearest hour",
      },
      {
        name: "pressureLevel",
        type: "200 | 250 | 300",
        defaultValue: "250",
        description: "Pressure level in hPa; 250 is about FL340",
      },
      {
        name: "step",
        type: "number",
        defaultValue: "about 300 points",
        description:
          "Grid spacing in degrees; Open-Meteo counts each point against its free quota",
      },
      {
        name: "field",
        type: "WindField",
        defaultValue: "-",
        description: "A wind field you already have; skips the request",
      },
      {
        name: "showSpeed",
        type: "boolean",
        defaultValue: "true",
        description: "Shade the map by wind speed",
      },
      {
        name: "speedOpacity",
        type: "number",
        defaultValue: "0.55",
        description: "Opacity of the speed shading",
      },
      {
        name: "colorStops",
        type: "JetStreamColorStop[]",
        defaultValue: "50 to 200 kt ramp",
        description: "Speed-to-color ramp: { speed, color, opacity }",
      },
      {
        name: "showStreamlines",
        type: "boolean",
        defaultValue: "true",
        description: "Draw streamlines that drift with the wind",
      },
      {
        name: "streamlineColor",
        type: "string",
        defaultValue: '"#0f172a"',
        description: "Streamline color",
      },
      {
        name: "streamlineOpacity",
        type: "number",
        defaultValue: "0.5",
        description: "Streamline opacity",
      },
      {
        name: "particleCount",
        type: "number",
        defaultValue: "900",
        description: "Number of streamline particles",
      },
      {
        name: "speedFactor",
        type: "number",
        defaultValue: "1",
        description: "Multiplier for how fast the streamlines move",
      },
      {
        name: "animate",
        type: "boolean",
        defaultValue: "true",
        description:
          "Animate the streamlines; when false or with reduced motion they are drawn still",
      },
      {
        name: "onLoad",
        type: "(field: WindField) => void",
        defaultValue: "-",
        description: "Called with the wind field once it loads",
      },
      {
        name: "onError",
        type: "(error: Error) => void",
        defaultValue: "-",
        description: "Called when the wind field cannot be fetched",
      },
    ],
  },
  {
    id: "window-view-guide",
    name: "WindowViewGuide",
    description:
      "Which window to look out of on a timed flight. Marks sunrise, sunset, landmarks passed in daylight and aurora stretches along the route, tags each one left or right from its bearing relative to the heading, and recommends a seat side. Visual guidance only: real routings and schedules differ.",
    snippet: `<Map projection={{ type: "globe" }} center={[-45, 55]} zoom={1.6}>
  <FlightRoute from="SFO" to="LHR" showAirports />
  <WindowViewGuide from="SFO" to="LHR" departure="2026-12-18T21:00:00Z" />
</Map>`,
    mapCenter: [-45, 55],
    mapZoom: 1.6,
    projection: { type: "globe" },
    props: [
      {
        name: "from",
        type: "string | [number, number]",
        defaultValue: "-",
        description: "Origin airport: IATA code or [longitude, latitude]",
      },
      {
        name: "to",
        type: "string | [number, number]",
        defaultValue: "-",
        description: "Destination airport: IATA code or [longitude, latitude]",
      },
      {
        name: "departure",
        type: "Date | string | number",
        defaultValue: "-",
        description: "Departure time: a Date, ISO string, or Unix milliseconds",
      },
      {
        name: "durationMinutes",
        type: "number",
        defaultValue: "distance ÷ speedKmh",
        description: "Time in the air, in minutes",
      },
      {
        name: "speedKmh",
        type: "number",
        defaultValue: "850",
        description: "Average speed used to estimate the duration",
      },
      {
        name: "horizon",
        type: "number",
        defaultValue: "-0.833",
        description:
          "Sun elevation in degrees that counts as sunrise or sunset; about -4 matches cruising altitude",
      },
      {
        name: "landmarks",
        type: "WindowViewLandmark[]",
        defaultValue: "WINDOW_VIEW_LANDMARKS",
        description: "Landmarks to look for; areas take a radiusKm",
      },
      {
        name: "maxLandmarkDistanceKm",
        type: "number",
        defaultValue: "150",
        description: "Only list landmarks within this distance of the route",
      },
      {
        name: "landmarkMinSunElevation",
        type: "number",
        defaultValue: "0",
        description:
          "Lowest sun elevation at which a landmark counts as visible",
      },
      {
        name: "aurora",
        type: "boolean",
        defaultValue: "true",
        description: "Flag dark stretches at high geomagnetic latitude",
      },
      {
        name: "auroraLatitude",
        type: "number",
        defaultValue: "60",
        description:
          "Absolute geomagnetic latitude where aurora becomes likely",
      },
      {
        name: "auroraMaxSunElevation",
        type: "number",
        defaultValue: "-12",
        description: "How dark the sky must be for aurora (sun elevation)",
      },
      {
        name: "seatLetters",
        type: "{ left: string; right: string }",
        defaultValue: '{ left: "A", right: "K" }',
        description: "Window seat letters used in the recommendation",
      },
      {
        name: "progress",
        type: "number",
        defaultValue: "-",
        description:
          "Current flight progress from 0 to 1, drawn on the timeline",
      },
      {
        name: "showMarkers",
        type: "boolean",
        defaultValue: "true",
        description: "Mark each event on the map",
      },
      {
        name: "showLabels",
        type: "boolean",
        defaultValue: "true",
        description:
          "Label markers with the event, time after takeoff and side",
      },
      {
        name: "showSightLines",
        type: "boolean",
        defaultValue: "true",
        description:
          "Dashed line to each landmark and a glow on aurora stretches",
      },
      {
        name: "panel",
        type: '"top-left" | "top-right" | "bottom-left" | "bottom-right" | false',
        defaultValue: '"bottom-left"',
        description:
          "Where to place the timeline panel, or false to render WindowViewTimeline yourself",
      },
      {
        name: "compactPanel",
        type: "boolean",
        defaultValue: "false",
        description: "Hide the event list in the panel",
      },
      {
        name: "panelClassName",
        type: "string",
        defaultValue: "-",
        description: "Additional CSS classes for the panel",
      },
      {
        name: "onGuideChange",
        type: "(guide: WindowViewGuideResult | null) => void",
        defaultValue: "-",
        description:
          "Called with the computed events, side scores and recommended seat",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the map layers",
      },
    ],
  },
  {
    id: "etops-layer",
    name: "EtopsLayer",
    description:
      "Draws the ETOPS diversion area for twin-engine aircraft: a circle around each alternate airport sized by the approved one-engine flying time. Give it a route and it colors the stretches beyond the limit, and hovering the route shows the nearest alternate and the diversion time.",
    snippet: `<Map projection={{ type: "globe" }} center={[-170, 42]} zoom={1.5}>
  <EtopsLayer from="TPE" to="SFO" etopsMinutes={120} circles="route" />
</Map>`,
    mapCenter: [-170, 42],
    mapZoom: 1.5,
    projection: { type: "globe" },
    props: [
      {
        name: "etopsMinutes",
        type: "number",
        defaultValue: "-",
        description:
          "ETOPS approval in minutes of one-engine flying time, such as 60, 120, 180 or 330",
      },
      {
        name: "speedKnots",
        type: "number",
        defaultValue: "420",
        description:
          "One-engine-inoperative cruise speed in still air; sets each circle's radius",
      },
      {
        name: "alternates",
        type: "readonly EtopsAlternateInput[]",
        defaultValue: "ETOPS_ALTERNATES",
        description:
          "Diversion airports: IATA codes, [lng, lat] pairs, or { name, coordinates }",
      },
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description:
          "Route origin; with to, the route is checked against the limit",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Route destination",
      },
      {
        name: "includeEndpoints",
        type: "boolean",
        defaultValue: "true",
        description: "Count the route's origin and destination as alternates",
      },
      {
        name: "circles",
        type: '"all" | "route" | "none"',
        defaultValue: '"all"',
        description:
          "Draw every alternate's circle, only those nearest somewhere on the route, or none",
      },
      {
        name: "color",
        type: "string",
        defaultValue: '"#0284c7"',
        description: "Coverage circle color",
      },
      {
        name: "fillOpacity",
        type: "number",
        defaultValue: "0.06",
        description: "Fill opacity of each circle",
      },
      {
        name: "routeColor",
        type: "string",
        defaultValue: '"#0f172a"',
        description: "Route color where an alternate is within the limit",
      },
      {
        name: "warningColor",
        type: "string",
        defaultValue: '"#dc2626"',
        description: "Route and readout color beyond the limit",
      },
      {
        name: "routeWidth",
        type: "number",
        defaultValue: "3",
        description: "Route line width in pixels",
      },
      {
        name: "showAlternates",
        type: "boolean",
        defaultValue: "true",
        description: "Draw a dot at each alternate",
      },
      {
        name: "showLabels",
        type: "boolean",
        defaultValue: "true",
        description:
          "Label alternates; with a route, only those used on the route",
      },
      {
        name: "interactive",
        type: "boolean",
        defaultValue: "true",
        description:
          "Show the nearest alternate and diversion time while hovering the route",
      },
      {
        name: "progress",
        type: "number",
        defaultValue: "-",
        description:
          "Pin the diversion readout to a point on the route (0 to 1); hover overrides it",
      },
      {
        name: "samples",
        type: "number",
        defaultValue: "256",
        description: "Points sampled along the route",
      },
      {
        name: "steps",
        type: "number",
        defaultValue: "96",
        description: "Vertices per coverage circle",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the layer's sources and layers",
      },
      {
        name: "onAnalysisChange",
        type: "(analysis: EtopsRouteAnalysis | null) => void",
        defaultValue: "-",
        description:
          "Called with the route analysis (samples, stretches beyond the limit, worst point), or null when the route is removed",
      },
    ],
  },
  {
    id: "airspace-avoidance-layer",
    name: "AirspaceAvoidanceLayer",
    description:
      "Compares the great circle with the shortest route around closed airspace: the ideal route as a dashed line, the detour as a solid one, the closed zones as translucent polygons, and the extra distance, flying time and fuel. Comes with sample zones for Russia, Ukraine, Belarus, North Korea and Iran, and takes your own GeoJSON. A zone that contains the origin or destination is left out, since the flight can't avoid it.",
    snippet: `<Map projection={{ type: "globe" }} center={[62, 44]} zoom={1.55}>
  <AirspaceAvoidanceLayer
    from="TPE"
    to="LHR"
    zones={["russia", "ukraine", "belarus"]}
  />
</Map>`,
    mapCenter: [62, 44],
    mapZoom: 1.55,
    projection: { type: "globe" },
    props: [
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description: "Route origin",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Route destination",
      },
      {
        name: "zones",
        type: "readonly AirspaceZoneInput[]",
        defaultValue: '["russia", "ukraine", "belarus"]',
        description:
          'Closed airspace: built-in ids ("russia", "ukraine", "belarus", "north-korea", "iran"), AirspaceZone objects, or GeoJSON Polygons, MultiPolygons, Features and FeatureCollections',
      },
      {
        name: "marginKm",
        type: "number",
        defaultValue: "25",
        description:
          "How far each corner of the detour is moved outward from its border vertex; legs between corners only avoid crossing it",
      },
      {
        name: "cruiseSpeedKnots",
        type: "number",
        defaultValue: "480",
        description: "Cruise speed in still air, for the flying times",
      },
      {
        name: "fuelBurnKgPerHour",
        type: "number",
        defaultValue: "6000",
        description: "Fuel burn for the extra fuel and CO₂",
      },
      {
        name: "showGreatCircle",
        type: "boolean",
        defaultValue: "true",
        description: "Draw the ideal great circle as a dashed line",
      },
      {
        name: "showZones",
        type: "boolean",
        defaultValue: "true",
        description: "Fill the closed zones",
      },
      {
        name: "showZoneLabels",
        type: "boolean",
        defaultValue: "true",
        description: "Label each closed zone with its name",
      },
      {
        name: "showWaypoints",
        type: "boolean",
        defaultValue: "true",
        description: "Mark the corners the detour bends around",
      },
      {
        name: "showSummary",
        type: "boolean",
        defaultValue: "true",
        description: "Show the extra distance, time and fuel on the detour",
      },
      {
        name: "routeColor",
        type: "string",
        defaultValue: '"#0f172a"',
        description: "Detour color",
      },
      {
        name: "greatCircleColor",
        type: "string",
        defaultValue: '"#64748b"',
        description: "Great-circle color",
      },
      {
        name: "zoneColor",
        type: "string",
        defaultValue: '"#dc2626"',
        description: "Closed-zone color",
      },
      {
        name: "zoneOpacity",
        type: "number",
        defaultValue: "0.16",
        description:
          "Fill opacity of zones the great circle crosses; other zones use half",
      },
      {
        name: "routeWidth",
        type: "number",
        defaultValue: "3",
        description: "Detour line width in pixels",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the layer's sources and layers",
      },
      {
        name: "onAnalysisChange",
        type: "(analysis: AirspaceAvoidanceAnalysis | null) => void",
        defaultValue: "-",
        description:
          "Called with both distances and times, the extra distance, time, fuel and CO₂, the zones in the way and the detour's turn points",
      },
    ],
  },
  {
    id: "flight-flow",
    name: "FlightFlow",
    description:
      "Distributes multiple aircraft silhouettes across weighted routes and supports both animated traffic flow and a static traffic snapshot.",
    snippet: `<Map center={[123.5, 25]} zoom={3.05}>
  <FlightFlow
    routes={[
      { from: "HND", to: "TPE", value: 14 },
      { from: "ICN", to: "TPE", value: 8 },
      { from: "HKG", to: "TPE", value: 11 },
      { from: "BKK", to: "TPE", value: 7 },
      { from: "MNL", to: "TPE", value: 6 },
    ]}
    aircraftCount={30}
    animate
  />
</Map>`,
    mapCenter: [123.5, 25],
    mapZoom: 3.05,
    props: [
      {
        name: "routes",
        type: "readonly FlightFlowRoute[]",
        defaultValue: "-",
        description:
          "Aircraft routes with relative weights or exact per-route aircraft counts",
      },
      {
        name: "id",
        type: "string",
        defaultValue: "auto-generated",
        description: "Unique identifier for the traffic-flow map layers",
      },
      {
        name: "color",
        type: "string",
        defaultValue: '"#f59e0b"',
        description: "Aircraft icon color",
      },
      {
        name: "showRoutes",
        type: "boolean",
        defaultValue: "false",
        description: "Show subtle guide routes beneath the aircraft",
      },
      {
        name: "routeColor",
        type: "string",
        defaultValue: '"#94a3b8"',
        description: "Guide route color",
      },
      {
        name: "routeOpacity",
        type: "number",
        defaultValue: "0.16",
        description: "Guide route opacity",
      },
      {
        name: "routeWidth",
        type: "number",
        defaultValue: "1",
        description: "Base guide route width",
      },
      {
        name: "animate",
        type: "boolean",
        defaultValue: "true",
        description: "Move aircraft continuously along their routes",
      },
      {
        name: "aircraftCount",
        type: "number",
        defaultValue: "24",
        description:
          "Approximate total aircraft count distributed by route value",
      },
      {
        name: "aircraftSize",
        type: "number",
        defaultValue: "18",
        description: "Aircraft icon size in pixels",
      },
      {
        name: "duration",
        type: "number",
        defaultValue: "12000",
        description: "Milliseconds per route traversal",
      },
      {
        name: "npoints",
        type: "number",
        defaultValue: "100",
        description: "Great-circle route sampling density",
      },
      {
        name: "particleCount",
        type: "number",
        defaultValue: "-",
        description: "Deprecated alias for aircraftCount",
      },
      {
        name: "particleSize",
        type: "number",
        defaultValue: "-",
        description: "Deprecated size input; use aircraftSize instead",
      },
      {
        name: "tailLength",
        type: "number",
        defaultValue: "-",
        description:
          "Deprecated and ignored; aircraft tails are no longer rendered",
      },
    ],
    extra: [
      {
        title: "FlightFlowRoute",
        props: [
          {
            name: "from",
            type: "AirportRef",
            defaultValue: "-",
            description: "Route origin and aircraft travel direction",
          },
          {
            name: "to",
            type: "AirportRef",
            defaultValue: "-",
            description: "Route destination",
          },
          {
            name: "value",
            type: "number",
            defaultValue: "1",
            description:
              "Relative traffic weight used to distribute aircraftCount and scale guide route width",
          },
          {
            name: "aircraftCount",
            type: "number",
            defaultValue: "-",
            description:
              "Exact aircraft count for this route; overrides weighted distribution",
          },
        ],
      },
    ],
  },
  {
    id: "flight-time-zones",
    name: "FlightTimeZoneStrip",
    description:
      "Shows a flight's local departure and arrival times, the time difference, every time zone and the date line along the route, the stretch that is night at the destination, and jet lag tips. FlightTimeZoneCrossings marks the same boundaries on the map.",
    snippet: `<FlightTimeZoneStrip
  from="TPE"
  to="LAX"
  departure="2026-12-17T23:40"
  durationMinutes={690}
/>`,
    mapCenter: [180, 8],
    mapZoom: 1.3,
    renderWorldCopies: true,
    props: [
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description: "Departure airport: IATA code or [longitude, latitude]",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Arrival airport: IATA code or [longitude, latitude]",
      },
      {
        name: "departure",
        type: "Date | string | number",
        defaultValue: "-",
        description:
          'Departure time; a string without an offset, like "2026-12-17T23:40", is local time at the origin',
      },
      {
        name: "durationMinutes",
        type: "number",
        defaultValue: "estimated from distance",
        description: "Time in the air, in minutes",
      },
      {
        name: "fromTimeZone",
        type: "string",
        defaultValue: "airport's time zone",
        description:
          "IANA time zone of the origin, for coordinates or overrides",
      },
      {
        name: "toTimeZone",
        type: "string",
        defaultValue: "airport's time zone",
        description:
          "IANA time zone of the destination, for coordinates or overrides",
      },
      {
        name: "progress",
        type: "number",
        defaultValue: "-",
        description:
          "Flight progress from 0 to 1; shows the aircraft and both local clocks",
      },
      {
        name: "showTips",
        type: "boolean",
        defaultValue: "true",
        description: "Show jet lag tips under the strip",
      },
      {
        name: "showZoneLabels",
        type: "boolean",
        defaultValue: "true",
        description: "Label each time zone boundary with its UTC offset",
      },
      {
        name: "locale",
        type: "string",
        defaultValue: '"en-US"',
        description: "Locale for dates and weekdays",
      },
      {
        name: "hour12",
        type: "boolean",
        defaultValue: "false",
        description: "Use a 12-hour clock",
      },
      {
        name: "className",
        type: "string",
        defaultValue: "-",
        description: "Additional CSS classes for the card",
      },
      {
        name: "onTimelineChange",
        type: "(timeline: FlightTimeline) => void",
        defaultValue: "-",
        description:
          "Called with the computed times, crossings and tips; getFlightTimeline returns the same outside React",
      },
    ],
    extra: [
      {
        title: "FlightTimeZoneCrossings",
        props: [
          {
            name: "from",
            type: "AirportRef",
            defaultValue: "-",
            description:
              "Departure airport: IATA code or [longitude, latitude]",
          },
          {
            name: "to",
            type: "AirportRef",
            defaultValue: "-",
            description: "Arrival airport: IATA code or [longitude, latitude]",
          },
          {
            name: "durationMinutes",
            type: "number",
            defaultValue: "estimated from distance",
            description: "Time in the air, for the times in marker titles",
          },
          {
            name: "showDateLine",
            type: "boolean",
            defaultValue: "true",
            description: "Draw the International Date Line across the map",
          },
          {
            name: "showZones",
            type: "boolean",
            defaultValue: "true",
            description:
              "Mark each time zone boundary the route crosses with its new UTC offset",
          },
          {
            name: "dateLineColor",
            type: "string",
            defaultValue: '"#d97706"',
            description: "Color of the date line and its marker",
          },
          {
            name: "id",
            type: "string",
            defaultValue: "auto-generated",
            description: "Unique identifier for the date line layer",
          },
        ],
      },
    ],
  },
  {
    id: "flight-altitude-profile",
    name: "FlightAltitudeProfile",
    description:
      "A vertical profile under the map: the aircraft's altitude, the ground below from Open-Meteo or your own elevations, top of climb and top of descent. Hover or drag it to read altitude, height above the ground and the distance to the top of descent; FlightAltitudeProfileMarkers moves the map marker with it.",
    snippet: `<FlightAltitudeProfile
  from="KTM"
  to="PEK"
  progress={progress}
  onProgressChange={setProgress}
/>`,
    mapCenter: [101, 29],
    mapZoom: 2.6,
    props: [
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description: "Departure airport: IATA code or [longitude, latitude]",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Arrival airport: IATA code or [longitude, latitude]",
      },
      {
        name: "cruiseAltitudeFt",
        type: "number",
        defaultValue: "37000",
        description:
          "Cruise altitude in feet for the modelled climb, cruise and descent",
      },
      {
        name: "altitudes",
        type: "number[]",
        defaultValue: "-",
        description:
          "Your own altitudes in feet, evenly spaced from takeoff to landing (a recorded track or flight plan); replaces the model",
      },
      {
        name: "terrain",
        type: '"open-meteo" | number[] | false',
        defaultValue: '"open-meteo"',
        description:
          "Ground under the route: fetched from Open-Meteo's free elevation API, your own elevations in meters evenly spaced along the route, or hidden",
      },
      {
        name: "terrainEndpoint",
        type: "string",
        defaultValue: "Open-Meteo",
        description: 'Elevation endpoint used when terrain is "open-meteo"',
      },
      {
        name: "durationMinutes",
        type: "number",
        defaultValue: "estimated from distance",
        description: "Time in the air, for the minutes to the top of descent",
      },
      {
        name: "climbNmPer1000Ft",
        type: "number",
        defaultValue: "3.5",
        description: "Climb gradient in nautical miles per 1,000 ft",
      },
      {
        name: "descentNmPer1000Ft",
        type: "number",
        defaultValue: "3",
        description:
          "Descent gradient in nautical miles per 1,000 ft; 3 is the 3° path",
      },
      {
        name: "samples",
        type: "number",
        defaultValue: "160",
        description:
          "Points along the route for a modelled profile, at least 16",
      },
      {
        name: "progress",
        type: "number",
        defaultValue: "-",
        description: "Selected point from 0 (takeoff) to 1 (landing)",
      },
      {
        name: "onProgressChange",
        type: "(progress: number) => void",
        defaultValue: "-",
        description:
          "Called as the pointer moves over the profile, on drag and on arrow keys; drive FlightRoute and the markers with it",
      },
      {
        name: "units",
        type: '"ft" | "m"',
        defaultValue: '"ft"',
        description: "Units for altitudes",
      },
      {
        name: "height",
        type: "number",
        defaultValue: "132",
        description: "Chart height in pixels",
      },
      {
        name: "compact",
        type: "boolean",
        defaultValue: "false",
        description: "One-line readout instead of the four stats, for overlays",
      },
      {
        name: "className",
        type: "string",
        defaultValue: "-",
        description: "Additional CSS classes for the card",
      },
      {
        name: "onProfileChange",
        type: "(profile: FlightAltitudeProfileResult) => void",
        defaultValue: "-",
        description:
          "Called with the profile, and again when terrain arrives; getFlightAltitudeProfile returns the same outside React",
      },
    ],
    extra: [
      {
        title: "FlightAltitudeProfileMarkers",
        props: [
          {
            name: "from",
            type: "AirportRef",
            defaultValue: "-",
            description:
              "Departure airport: IATA code or [longitude, latitude]",
          },
          {
            name: "to",
            type: "AirportRef",
            defaultValue: "-",
            description: "Arrival airport: IATA code or [longitude, latitude]",
          },
          {
            name: "profile",
            type: "FlightAltitudeProfileResult | null",
            defaultValue: "-",
            description:
              "The profile from onProfileChange, so the tag shows the same altitude and ground as the strip",
          },
          {
            name: "progress",
            type: "number",
            defaultValue: "-",
            description:
              "Selected point from 0 to 1; shows an altitude tag there",
          },
          {
            name: "cruiseAltitudeFt",
            type: "number",
            defaultValue: "37000",
            description: "Cruise altitude when no profile is given",
          },
          {
            name: "altitudes",
            type: "number[]",
            defaultValue: "-",
            description: "Your own altitudes in feet when no profile is given",
          },
          {
            name: "durationMinutes",
            type: "number",
            defaultValue: "estimated from distance",
            description: "Time in the air when no profile is given",
          },
          {
            name: "showTopOfClimb",
            type: "boolean",
            defaultValue: "true",
            description: "Mark the top of climb (TOC) on the map",
          },
          {
            name: "showTopOfDescent",
            type: "boolean",
            defaultValue: "true",
            description: "Mark the top of descent (TOD) on the map",
          },
          {
            name: "units",
            type: '"ft" | "m"',
            defaultValue: '"ft"',
            description: "Units for the altitude tag",
          },
        ],
      },
    ],
  },
  {
    id: "flight-chase-camera",
    name: "FlightChaseCamera",
    description:
      "A camera controller for <Map> that follows an aircraft on the globe from behind the tail, in orbit, or low and looking ahead. It eases every move with the progress and heading, lets go when the user drags the map, and re-locks with one click.",
    snippet: `<Map projection={{ type: "globe" }}>
  <FlightTracker from="TPE" to="SFO" progress={progress} />
  <FlightChaseCamera from="TPE" to="SFO" progress={progress} />
</Map>`,
    mapCenter: [121.2, 25],
    mapZoom: 4,
    projection: { type: "globe" },
    props: [
      {
        name: "from",
        type: "AirportRef",
        defaultValue: "-",
        description:
          "Departure airport; with to and progress, the camera follows the great circle",
      },
      {
        name: "to",
        type: "AirportRef",
        defaultValue: "-",
        description: "Arrival airport: IATA code or [longitude, latitude]",
      },
      {
        name: "progress",
        type: "number",
        defaultValue: "0",
        description:
          "Flight progress from 0 to 1; pass the same value as FlightTracker or FlightRoute's animate",
      },
      {
        name: "position",
        type: "[number, number]",
        defaultValue: "-",
        description:
          "Explicit aircraft position for live feeds or AircraftTrail; takes precedence over from/to/progress",
      },
      {
        name: "heading",
        type: "number",
        defaultValue: "course from the previous position",
        description: "Aircraft heading in degrees clockwise from north",
      },
      {
        name: "mode",
        type: '"chase" | "orbit" | "forward"',
        defaultValue: "-",
        description:
          "Camera mode (controlled): behind the tail, circling, or low and looking ahead",
      },
      {
        name: "defaultMode",
        type: '"chase" | "orbit" | "forward"',
        defaultValue: '"chase"',
        description: "Initial mode when mode is not controlled",
      },
      {
        name: "onModeChange",
        type: "(mode: FlightChaseCameraMode) => void",
        defaultValue: "-",
        description: "Called when a mode button is pressed",
      },
      {
        name: "locked",
        type: "boolean",
        defaultValue: "-",
        description: "Whether the camera follows the aircraft (controlled)",
      },
      {
        name: "defaultLocked",
        type: "boolean",
        defaultValue: "true",
        description: "Initial lock when locked is not controlled",
      },
      {
        name: "onLockedChange",
        type: "(locked: boolean) => void",
        defaultValue: "-",
        description:
          "Called with false when the user drags, rotates or tilts the map, and with true on re-lock",
      },
      {
        name: "zoom",
        type: "number",
        defaultValue: "5.4 / 5 / 6.6 by mode",
        description:
          "Override the shot's zoom; wheel and pinch zoom while locked adjust it",
      },
      {
        name: "pitch",
        type: "number",
        defaultValue: "60 / 52 / 76 by mode",
        description: "Override the shot's tilt in degrees (up to 85)",
      },
      {
        name: "offset",
        type: "number",
        defaultValue: "0.18 / 0 / 0.26 by mode",
        description:
          "Where the aircraft sits, as a fraction of the map height below the centre",
      },
      {
        name: "orbitSpeed",
        type: "number",
        defaultValue: "12",
        description:
          "Orbit speed in degrees per second; holds still when the user prefers reduced motion",
      },
      {
        name: "smoothing",
        type: "number",
        defaultValue: "0.45",
        description:
          "Seconds the camera takes to settle on a new target; 0 snaps every frame",
      },
      {
        name: "showControls",
        type: "boolean",
        defaultValue: "true",
        description: "Show the mode switch and re-lock button over the map",
      },
      {
        name: "controlsPosition",
        type: '"top-left" | "top-right" | "bottom-left" | "bottom-right"',
        defaultValue: '"top-right"',
        description: "Corner for the controls",
      },
      {
        name: "className",
        type: "string",
        defaultValue: "-",
        description: "Additional CSS classes for the controls",
      },
    ],
  },
] as const;

export const satelliteComponentDoc: ComponentDoc = {
  id: "satellite-orbit",
  name: "SatelliteOrbit",
  description:
    "Renders a globe-based orbital path with an elevated satellite marker, ground track, and optional animated motion for space or telecom visualizations.",
  snippet: `<Map projection={{ type: "globe" }} center={[8, 16]} zoom={1.05}>
  <SatelliteOrbit
    inclination={51.6}
    ascendingNode={-28}
    name="ISS"
    showLabel
    animate={{ duration: 12000 }}
  />
</Map>`,
  mapCenter: [8, 16],
  mapZoom: 1.05,
  projection: { type: "globe" },
  props: [
    {
      name: "inclination",
      type: "number",
      defaultValue: "62",
      description: "Orbital inclination angle in degrees",
    },
    {
      name: "ascendingNode",
      type: "number",
      defaultValue: "-28",
      description: "Longitude of ascending node in degrees",
    },
    {
      name: "samples",
      type: "number",
      defaultValue: "300",
      description: "Orbit path sampling density",
    },
    {
      name: "altitudePx",
      type: "number",
      defaultValue: "28",
      description: "Visual elevation of the satellite above the globe",
    },
    {
      name: "orbitWidth",
      type: "number",
      defaultValue: "2.2",
      description: "Orbit stroke width",
    },
    {
      name: "groundTrackWidth",
      type: "number",
      defaultValue: "1.4",
      description: "Ground track stroke width",
    },
    {
      name: "orbitColor",
      type: "string",
      defaultValue: "theme-aware",
      description: "Primary orbit stroke color",
    },
    {
      name: "orbitGlowColor",
      type: "string",
      defaultValue: "theme-aware",
      description: "Orbit glow halo color",
    },
    {
      name: "groundTrackColor",
      type: "string",
      defaultValue: "theme-aware",
      description: "Projected ground track color on the globe surface",
    },
    {
      name: "satelliteConnectorColor",
      type: "string",
      defaultValue: "theme-aware",
      description: "Connector and antenna detail color",
    },
    {
      name: "showGlow",
      type: "boolean",
      defaultValue: "true",
      description: "Whether to render the orbit glow and marker halo",
    },
    {
      name: "showConnector",
      type: "boolean",
      defaultValue: "true",
      description:
        "Whether to draw the connector from globe surface to satellite",
    },
    {
      name: "orbitLineStyle",
      type: '"solid" | "dash" | "dot"',
      defaultValue: '"solid"',
      description: "Orbit path line style",
    },
    {
      name: "groundTrackLineStyle",
      type: '"solid" | "dash" | "dot"',
      defaultValue: '"dash"',
      description: "Ground track line style",
    },
    {
      name: "connectorLineStyle",
      type: '"solid" | "dash" | "dot"',
      defaultValue: '"dash"',
      description: "Connector line style",
    },
    {
      name: "animate",
      type: "boolean | SatelliteAnimationConfig",
      defaultValue: "false",
      description: "Enable orbital animation",
    },
    {
      name: "duration",
      type: "number",
      defaultValue: "16000",
      description: "Animation duration in milliseconds",
    },
    {
      name: "name",
      type: "string",
      defaultValue: "-",
      description: "Satellite label text",
    },
    {
      name: "showLabel",
      type: "boolean",
      defaultValue: "true",
      description: "Whether to show the satellite label",
    },
    {
      name: "labelPosition",
      type: '"top" | "bottom" | "left" | "right"',
      defaultValue: '"right"',
      description: "Satellite label anchor position",
    },
    {
      name: "satelliteIconSvg",
      type: "string",
      defaultValue: "-",
      description: "Custom satellite icon as an SVG string",
    },
    {
      name: "satelliteIconRotationOffset",
      type: "number",
      defaultValue: "0",
      description: "Rotation offset applied after automatic orbit alignment",
    },
  ],
  extra: [
    {
      title: "SatelliteAnimationConfig",
      props: [
        {
          name: "duration",
          type: "number",
          defaultValue: "16000",
          description: "Animation duration in milliseconds",
        },
      ],
    },
  ],
};

export const satelliteOrbitsComponentDoc: ComponentDoc = {
  id: "satellite-orbits",
  name: "SatelliteOrbits",
  description:
    "Renders multiple orbital overlays on the same globe with shared animation and marker styling, while keeping per-orbit path configuration configurable in the orbit dataset.",
  snippet: `<Map projection={{ type: "globe" }} center={[8, 16]} zoom={1.05}>
  <SatelliteOrbits
    orbits={[
      { inclination: 51.6, ascendingNode: -28, name: "ISS" },
      { inclination: 97.4, ascendingNode: 38, name: "NOAA-20" },
      { inclination: 53, ascendingNode: -120, name: "Starlink" },
    ]}
    showLabel
    animate={{ duration: 12000 }}
  />
</Map>`,
  mapCenter: [8, 16],
  mapZoom: 1.05,
  projection: { type: "globe" },
  props: [
    {
      name: "orbits",
      type: "readonly SatelliteOrbitData[]",
      defaultValue: "-",
      description: "Orbit dataset array; each item defines one orbital path",
    },
    {
      name: "duration",
      type: "number",
      defaultValue: "16000",
      description: "Shared animation duration in milliseconds",
    },
    {
      name: "samples",
      type: "number",
      defaultValue: "300",
      description: "Shared orbit sampling density",
    },
    {
      name: "altitudePx",
      type: "number",
      defaultValue: "28",
      description: "Shared visual elevation of satellites above the globe",
    },
    {
      name: "satelliteConnectorColor",
      type: "string",
      defaultValue: "theme-aware",
      description: "Shared connector and antenna detail color",
    },
    {
      name: "satelliteIconSvg",
      type: "string",
      defaultValue: "-",
      description: "Shared custom satellite icon as an SVG string",
    },
    {
      name: "satelliteIconRotationOffset",
      type: "number",
      defaultValue: "0",
      description:
        "Shared rotation offset applied after automatic orbit alignment",
    },
    {
      name: "showGlow",
      type: "boolean",
      defaultValue: "true",
      description: "Whether to render glow halos for all orbits",
    },
    {
      name: "showConnector",
      type: "boolean",
      defaultValue: "true",
      description:
        "Whether to draw connectors from globe surface to satellites",
    },
    {
      name: "connectorLineStyle",
      type: '"solid" | "dash" | "dot"',
      defaultValue: '"dash"',
      description: "Shared connector line style",
    },
    {
      name: "animate",
      type: "boolean | SatelliteAnimationConfig",
      defaultValue: "false",
      description: "Enable shared orbital animation",
    },
    {
      name: "showLabel",
      type: "boolean",
      defaultValue: "true",
      description: "Whether to show labels for all orbit entries with a name",
    },
    {
      name: "labelPosition",
      type: '"top" | "bottom" | "left" | "right"',
      defaultValue: '"right"',
      description: "Shared label anchor position",
    },
  ],
  extra: [
    {
      title: "SatelliteOrbitData",
      props: [
        {
          name: "inclination",
          type: "number",
          defaultValue: "62",
          description: "Per-orbit inclination angle in degrees",
        },
        {
          name: "ascendingNode",
          type: "number",
          defaultValue: "-28",
          description: "Per-orbit ascending node in degrees",
        },
        {
          name: "orbitColor",
          type: "string",
          defaultValue: "inherits from theme",
          description: "Per-orbit orbit stroke color override",
        },
        {
          name: "orbitGlowColor",
          type: "string",
          defaultValue: "inherits from theme",
          description: "Per-orbit glow color override",
        },
        {
          name: "groundTrackColor",
          type: "string",
          defaultValue: "inherits from theme",
          description: "Per-orbit ground track color override",
        },
        {
          name: "orbitWidth",
          type: "number",
          defaultValue: "-",
          description: "Per-orbit orbit stroke width override",
        },
        {
          name: "groundTrackWidth",
          type: "number",
          defaultValue: "-",
          description: "Per-orbit ground track stroke width override",
        },
        {
          name: "orbitLineStyle",
          type: '"solid" | "dash" | "dot"',
          defaultValue: '"solid"',
          description: "Per-orbit orbit line style",
        },
        {
          name: "groundTrackLineStyle",
          type: '"solid" | "dash" | "dot"',
          defaultValue: '"dash"',
          description: "Per-orbit ground track line style",
        },
        {
          name: "name",
          type: "string",
          defaultValue: "-",
          description: "Optional label shown for that orbit entry",
        },
      ],
    },
    {
      title: "SatelliteAnimationConfig",
      props: [
        {
          name: "duration",
          type: "number",
          defaultValue: "16000",
          description: "Animation duration in milliseconds",
        },
      ],
    },
  ],
};

export const satelliteComponentDocs: readonly ComponentDoc[] = [
  satelliteComponentDoc,
  satelliteOrbitsComponentDoc,
] as const;
