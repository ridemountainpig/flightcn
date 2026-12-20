import type { ComponentType } from "react";

import { LiveFlightTrackerDemo } from "@/components/recipes/demos/live-flight-tracker-demo";
import { AirlineRouteMapDemo } from "@/components/recipes/demos/airline-route-map-demo";
import { FlightHistoryMapDemo } from "@/components/recipes/demos/flight-history-map-demo";
import { DayNightFlightDemo } from "@/components/recipes/demos/day-night-flight-demo";
import { JetStreamFlightDemo } from "@/components/recipes/demos/jet-stream-flight-demo";
import { WindowViewGuideDemo } from "@/components/recipes/demos/window-view-guide-demo";
import { EtopsDiversionDemo } from "@/components/recipes/demos/etops-diversion-demo";
import { TimeZoneFlightDemo } from "@/components/recipes/demos/time-zone-flight-demo";
import { NightLightsFlightDemo } from "@/components/recipes/demos/night-lights-flight-demo";
import { ChaseCameraDemo } from "@/components/recipes/demos/chase-camera-demo";
import { AirspaceAvoidanceDemo } from "@/components/recipes/demos/airspace-avoidance-demo";
import { AltitudeProfileDemo } from "@/components/recipes/demos/altitude-profile-demo";

export type RecipeStep = {
  title: string;
  /** Prose paragraphs, separated by blank lines. */
  body: string;
  code?: string;
};

export type RecipeConfig = {
  /** URL segment under /recipes/. */
  slug: string;
  /** SEO-facing page title, e.g. "Build a Live Flight Tracker in React". */
  title: string;
  /** Short name for cards, chips and prev/next links. */
  navTitle: string;
  /** Meta description; also the card blurb on the index page. */
  description: string;
  /** Lead paragraph rendered under the h1. */
  intro: string;
  keywords: readonly string[];
  /** flightcn components this recipe uses, linked to their docs sections. */
  components: readonly { name: string; href: string }[];
  /** Registry item the install step adds, e.g. "@flightcn/flight". */
  installItem: string;
  demo: ComponentType<{ className?: string }>;
  /** One line under the live demo explaining what it shows. */
  demoNote: string;
  /** Optional link under the demo to a ready-made page built on the recipe. */
  cta?: { body: string; href: string; label: string };
  steps: readonly RecipeStep[];
  /** The complete component users copy at the end. */
  fullCode: string;
};

export const recipesConfig: readonly RecipeConfig[] = [
  {
    slug: "live-flight-tracker",
    title: "Build a Live Flight Tracker in React",
    navTitle: "Live Flight Tracker",
    description:
      "Build a live flight tracker in React with a controlled FlightTracker fed by any flight data API — completed and remaining route, aircraft position, altitude and speed.",
    intro:
      "FlightTracker is a controlled component: you hand it a progress value between 0 and 1 and it draws the completed route, the remaining route, and the aircraft in between. That makes live tracking a data problem, not a rendering problem — poll any flight API, turn the latest position into progress, and the map follows.",
    keywords: [
      "react flight tracker",
      "live flight tracking react",
      "flight tracker component",
      "opensky react",
      "real-time flight map",
    ],
    components: [
      { name: "FlightTracker", href: "/docs/flight#flight-tracker" },
    ],
    installItem: "@flightcn/flight",
    demo: LiveFlightTrackerDemo,
    demoNote:
      "The feed here is simulated — progress advances the way a polled API would. Wire the steps below to a real data source and nothing else changes.",
    steps: [
      {
        title: "Start with a controlled tracker",
        body: "Render a FlightTracker between two IATA codes and drive it with a static progress value first. The component splits the great-circle route at that fraction, places the aircraft on the split, and shows altitude and speed in the info card when you pass them.",
        code: `import { Map } from "@/components/ui/map";
import { FlightTracker } from "@/components/ui/flight";

export function LiveFlight() {
  return (
    <Map center={[131.2, 30.9]} zoom={3}>
      <FlightTracker
        from="TPE"
        to="NRT"
        progress={0.63}
        altitude={37000}
        speed={905}
      />
    </Map>
  );
}`,
      },
      {
        title: "Turn a live position into progress",
        body: "Flight APIs give you the aircraft's current coordinates, not a fraction. Convert the position into progress by comparing the distance already flown against the distance still to go — this stays accurate even when the aircraft drifts off the ideal great circle.\n\nThe built-in airport registry resolves both endpoints from their IATA codes, so the only input you need from your feed is a [longitude, latitude] pair.",
        code: `import { getAirportInfo } from "@/components/ui/flight";

function haversineKm(a: [number, number], b: [number, number]) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Fraction of the trip completed, from the aircraft's current position. */
function progressFromPosition(
  from: string,
  to: string,
  position: [number, number], // [longitude, latitude]
) {
  const origin = getAirportInfo(from);
  const destination = getAirportInfo(to);
  if (!origin || !destination) return 0;

  const flown = haversineKm([origin.longitude, origin.latitude], position);
  const remaining = haversineKm(position, [
    destination.longitude,
    destination.latitude,
  ]);
  return flown / (flown + remaining);
}`,
      },
      {
        title: "Poll your flight data source",
        body: "flightcn is a pure visualization layer, so the data source is entirely yours — OpenSky, FlightAware AeroAPI, an airline API, or your own backend over WebSocket. A small polling hook keeps the last known state when a request fails, so the aircraft never disappears mid-flight.\n\nOnly mapFeedToFlight knows your provider's response shape. With OpenSky state vectors, for example, longitude and latitude sit at indexes 5 and 6.",
        code: `import { useEffect, useState } from "react";

type LiveFlightState = {
  position: [number, number];
  altitude?: number;
  speed?: number;
};

/** Adapt this to your provider's response shape. */
function mapFeedToFlight(data: unknown): LiveFlightState | null {
  const state = (data as { states?: (number | string | null)[][] })
    .states?.[0];
  if (!state || state[5] == null || state[6] == null) return null;
  return {
    position: [Number(state[5]), Number(state[6])],
    altitude: state[7] != null ? Math.round(Number(state[7]) * 3.28) : undefined,
    speed: state[9] != null ? Math.round(Number(state[9]) * 3.6) : undefined,
  };
}

function useLiveFlight(url: string, intervalMs = 15000) {
  const [flight, setFlight] = useState<LiveFlightState | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const next = mapFeedToFlight(await response.json());
        if (!cancelled && next) setFlight(next);
      } catch {
        // Keep the last known position on transient errors.
      }
    }

    poll();
    const timer = setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [url, intervalMs]);

  return flight;
}`,
      },
      {
        title: "Render the tracker from the feed",
        body: "Wire the hook and the progress helper into FlightTracker. Every poll updates progress, altitude and speed; the completed segment, the remaining segment and the aircraft marker all move together.",
        code: `export function LiveFlightTracker({
  from,
  to,
  feedUrl,
}: {
  from: string;
  to: string;
  feedUrl: string;
}) {
  const flight = useLiveFlight(feedUrl);
  const progress = flight
    ? progressFromPosition(from, to, flight.position)
    : 0;

  return (
    <Map center={[131.2, 30.9]} zoom={3}>
      <FlightTracker
        from={from}
        to={to}
        progress={progress}
        altitude={flight?.altitude}
        speed={flight?.speed}
      />
    </Map>
  );
}`,
      },
    ],
    fullCode: `"use client";

import { useEffect, useState } from "react";

import { Map } from "@/components/ui/map";
import { FlightTracker, getAirportInfo } from "@/components/ui/flight";

type LiveFlightState = {
  position: [number, number]; // [longitude, latitude]
  altitude?: number;
  speed?: number;
};

function haversineKm(a: [number, number], b: [number, number]) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Fraction of the trip completed, from the aircraft's current position. */
function progressFromPosition(
  from: string,
  to: string,
  position: [number, number],
) {
  const origin = getAirportInfo(from);
  const destination = getAirportInfo(to);
  if (!origin || !destination) return 0;

  const flown = haversineKm([origin.longitude, origin.latitude], position);
  const remaining = haversineKm(position, [
    destination.longitude,
    destination.latitude,
  ]);
  return flown / (flown + remaining);
}

/** Adapt this to your provider's response shape (OpenSky shown here). */
function mapFeedToFlight(data: unknown): LiveFlightState | null {
  const state = (data as { states?: (number | string | null)[][] })
    .states?.[0];
  if (!state || state[5] == null || state[6] == null) return null;
  return {
    position: [Number(state[5]), Number(state[6])],
    altitude: state[7] != null ? Math.round(Number(state[7]) * 3.28) : undefined,
    speed: state[9] != null ? Math.round(Number(state[9]) * 3.6) : undefined,
  };
}

function useLiveFlight(url: string, intervalMs = 15000) {
  const [flight, setFlight] = useState<LiveFlightState | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const next = mapFeedToFlight(await response.json());
        if (!cancelled && next) setFlight(next);
      } catch {
        // Keep the last known position on transient errors.
      }
    }

    poll();
    const timer = setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [url, intervalMs]);

  return flight;
}

export function LiveFlightTracker({
  from,
  to,
  feedUrl,
}: {
  from: string;
  to: string;
  feedUrl: string;
}) {
  const flight = useLiveFlight(feedUrl);
  const progress = flight
    ? progressFromPosition(from, to, flight.position)
    : 0;

  return (
    <Map center={[131.2, 30.9]} zoom={3}>
      <FlightTracker
        from={from}
        to={to}
        progress={progress}
        altitude={flight?.altitude}
        speed={flight?.speed}
      />
    </Map>
  );
}`,
  },
  {
    slug: "airline-route-map",
    title: "Build an Airline Route Map in React",
    navTitle: "Airline Route Map",
    description:
      "Build an airline route map in React with FlightNetwork — weighted hub-and-spoke routes, airport nodes sized by traffic, and click-to-inspect selection.",
    intro:
      "An airline route map is a weighted network: busy routes should read thicker, busy airports bigger. FlightNetwork does both from a single routes array — each route's value drives its width and contributes to the size of both connected airport nodes, with hover and selection highlighting built in.",
    keywords: [
      "airline route map react",
      "flight network visualization",
      "hub and spoke map",
      "react route network",
      "airline network map",
    ],
    components: [
      { name: "FlightNetwork", href: "/docs/flight#flight-network" },
    ],
    installItem: "@flightcn/flight",
    demo: AirlineRouteMapDemo,
    demoNote:
      "A TPE hub network weighted by weekly departures. Hover any airport to highlight its routes, click to select it and read its traffic.",
    steps: [
      {
        title: "Shape your route data",
        body: "Each route is an origin, a destination and a relative weight. Use whatever metric matters to you — weekly departures, seats, passengers — the network only cares that values are comparable. Airports are referenced by IATA code and resolved from the built-in registry, so there are no coordinates to manage.",
        code: `import type { FlightNetworkRoute } from "@/components/ui/flight";

/** Weekly departures per route — value drives width and node size. */
const AIRLINE_ROUTES: FlightNetworkRoute[] = [
  { from: "TPE", to: "HND", value: 21 },
  { from: "TPE", to: "NRT", value: 17 },
  { from: "TPE", to: "KIX", value: 14 },
  { from: "TPE", to: "ICN", value: 14 },
  { from: "TPE", to: "HKG", value: 18 },
  { from: "TPE", to: "SIN", value: 12 },
  { from: "TPE", to: "BKK", value: 10 },
  { from: "TPE", to: "MNL", value: 7 },
  { from: "TPE", to: "SGN", value: 6 },
  { from: "TPE", to: "SYD", value: 4 },
  { from: "TPE", to: "LAX", value: 9 },
  { from: "TPE", to: "SFO", value: 7 },
  { from: "TPE", to: "SEA", value: 4 },
  { from: "TPE", to: "YVR", value: 5 },
];`,
      },
      {
        title: "Render the network",
        body: "Drop FlightNetwork on a Map and pass the routes. The map is centered on the Pacific with renderWorldCopies on, so transpacific routes cross the date line instead of being cut off at the edge of a single world. Route widths interpolate between minRouteWidth and maxRouteWidth, node sizes between minNodeSize and maxNodeSize — tune those four props and the two colors to match your brand instead of restyling individual routes.",
        code: `import { Map } from "@/components/ui/map";
import { FlightNetwork } from "@/components/ui/flight";

export function AirlineRouteMap() {
  return (
    <Map center={[168, 15]} zoom={1.55} renderWorldCopies>
      <FlightNetwork
        routes={AIRLINE_ROUTES}
        color="#64748b"
        highlightColor="#0f172a"
        minRouteWidth={0.75}
        maxRouteWidth={2.75}
      />
    </Map>
  );
}`,
      },
      {
        title: "Control the selection",
        body: 'Hover highlighting is built in. For click-to-inspect behavior, make the selection controlled: FlightNetwork reports clicks through onAirportSelect, and whatever airport you pass back through selectedAirport stays highlighted. From there the same routes array answers questions like "how many routes serve this airport" for a side panel or stats card.',
        code: `import { useMemo, useState } from "react";

export function AirlineRouteMap() {
  const [selected, setSelected] = useState<string | null>(null);

  const selectedRoutes = useMemo(
    () =>
      AIRLINE_ROUTES.filter(
        (route) => route.from === selected || route.to === selected,
      ),
    [selected],
  );

  return (
    <Map center={[168, 15]} zoom={1.55} renderWorldCopies>
      <FlightNetwork
        routes={AIRLINE_ROUTES}
        selectedAirport={selected}
        onAirportSelect={setSelected}
      />
    </Map>
  );
}`,
      },
    ],
    fullCode: `"use client";

import { useMemo, useState } from "react";

import { Map } from "@/components/ui/map";
import { FlightNetwork, getAirportInfo } from "@/components/ui/flight";
import type { FlightNetworkRoute } from "@/components/ui/flight";

/** Weekly departures per route — value drives width and node size. */
const AIRLINE_ROUTES: FlightNetworkRoute[] = [
  { from: "TPE", to: "HND", value: 21 },
  { from: "TPE", to: "NRT", value: 17 },
  { from: "TPE", to: "KIX", value: 14 },
  { from: "TPE", to: "ICN", value: 14 },
  { from: "TPE", to: "HKG", value: 18 },
  { from: "TPE", to: "SIN", value: 12 },
  { from: "TPE", to: "BKK", value: 10 },
  { from: "TPE", to: "MNL", value: 7 },
  { from: "TPE", to: "SGN", value: 6 },
  { from: "TPE", to: "SYD", value: 4 },
  { from: "TPE", to: "LAX", value: 9 },
  { from: "TPE", to: "SFO", value: 7 },
  { from: "TPE", to: "SEA", value: 4 },
  { from: "TPE", to: "YVR", value: 5 },
];

export function AirlineRouteMap() {
  const [selected, setSelected] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (!selected) return null;
    const info = getAirportInfo(selected);
    const routes = AIRLINE_ROUTES.filter(
      (route) => route.from === selected || route.to === selected,
    );
    const weeklyFlights = routes.reduce(
      (total, route) => total + (route.value ?? 1),
      0,
    );
    return { info, routes: routes.length, weeklyFlights };
  }, [selected]);

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl">
      <Map center={[168, 15]} zoom={1.55} renderWorldCopies>
        <FlightNetwork
          routes={AIRLINE_ROUTES}
          selectedAirport={selected}
          onAirportSelect={setSelected}
        />
      </Map>
      {summary && (
        <div className="absolute bottom-4 left-4 rounded-xl border bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
          <p className="font-mono text-sm font-semibold">
            {selected}
            <span className="ml-2 font-sans font-normal text-slate-500">
              {summary.info?.city}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {summary.routes} routes · {summary.weeklyFlights} weekly flights
          </p>
        </div>
      )}
    </div>
  );
}`,
  },
  {
    slug: "flight-history-map",
    title: "Visualize Your Flight History in React",
    navTitle: "Flight History Map",
    description:
      "Visualize your flight history in React with FlightRoutes — draw a year of flights from IATA codes and compute flights, airports, countries and distance from the same log.",
    intro:
      "A personal flight map needs exactly one input: a log of where you flew. FlightRoutes draws every leg as a great-circle arc straight from IATA codes, and because the built-in airport registry knows each airport's city, country and coordinates, the same log also yields your travel stats — flights, airports, countries and total distance.",
    keywords: [
      "flight history map react",
      "personal flight map",
      "visualize flights react",
      "travel map component",
      "flight log visualization",
    ],
    components: [{ name: "FlightRoutes", href: "/docs/flight#flight-routes" }],
    installItem: "@flightcn/flight",
    demo: FlightHistoryMapDemo,
    demoNote:
      "Twelve flights from one year of travel — the stats bar is computed from the same array that draws the routes.",
    cta: {
      body: "Rather skip the code? Paste your own flights into Flight Passport for the same map and stats, plus a year in review you can share.",
      href: "/passport",
      label: "Make your flight passport",
    },
    steps: [
      {
        title: "Log your flights",
        body: "One entry per leg: origin, destination, and optionally the date. Round trips are just two entries. This is deliberately the simplest format you could export from a spreadsheet, a notes app, or an airline's booking history.",
        code: `const FLIGHTS = [
  { from: "TPE", to: "HND", date: "2026-01-09" },
  { from: "HND", to: "TPE", date: "2026-01-14" },
  { from: "TPE", to: "ICN", date: "2026-03-02" },
  { from: "ICN", to: "TPE", date: "2026-03-06" },
  { from: "TPE", to: "SIN", date: "2026-04-18" },
  { from: "SIN", to: "BKK", date: "2026-04-23" },
  { from: "BKK", to: "TPE", date: "2026-04-27" },
  { from: "TPE", to: "SFO", date: "2026-06-11" },
  { from: "SFO", to: "JFK", date: "2026-06-15" },
  { from: "JFK", to: "TPE", date: "2026-06-24" },
  { from: "TPE", to: "KIX", date: "2026-09-04" },
  { from: "KIX", to: "TPE", date: "2026-09-08" },
];`,
      },
      {
        title: "Draw every route",
        body: "FlightRoutes takes the whole log at once — extra fields like date pass through untouched. Centering on the Pacific with renderWorldCopies on keeps transpacific legs in one continuous view. Airport markers and code labels come from the same two props you'd use on a single route.",
        code: `import { Map } from "@/components/ui/map";
import { FlightRoutes } from "@/components/ui/flight";

export function FlightHistoryMap() {
  return (
    <Map center={[178, 34]} zoom={1.6} renderWorldCopies>
      <FlightRoutes routes={FLIGHTS} showAirports showLabel width={1.75} />
    </Map>
  );
}`,
      },
      {
        title: "Compute your travel stats",
        body: "Every stat derives from the log. getAirportInfo resolves each IATA code to its name, city, country and coordinates, so unique airports and countries are set lookups, and total distance is a haversine sum over the legs.",
        code: `import { getAirportInfo } from "@/components/ui/flight";

function haversineKm(a: [number, number], b: [number, number]) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function computeStats(flights: { from: string; to: string }[]) {
  const airports = new Set<string>();
  const countries = new Set<string>();
  let distanceKm = 0;

  for (const flight of flights) {
    const from = getAirportInfo(flight.from);
    const to = getAirportInfo(flight.to);
    if (!from || !to) continue;
    airports.add(from.code).add(to.code);
    countries.add(from.country);
    countries.add(to.country);
    distanceKm += haversineKm(
      [from.longitude, from.latitude],
      [to.longitude, to.latitude],
    );
  }

  return {
    flights: flights.length,
    airports: airports.size,
    countries: countries.size,
    distanceKm: Math.round(distanceKm),
  };
}`,
      },
      {
        title: "Show the stats with the map",
        body: "Render the numbers wherever fits your layout — a bar under the map, an overlay card, or a share image. The demo above overlays them on the map; the full code below does the same, ready to screenshot and post.",
        code: `const stats = computeStats(FLIGHTS);

<div className="grid grid-cols-4 divide-x rounded-xl border bg-white/95">
  {[
    { label: "Flights", value: stats.flights },
    { label: "Airports", value: stats.airports },
    { label: "Countries", value: stats.countries },
    { label: "Distance", value: \`\${stats.distanceKm.toLocaleString()} km\` },
  ].map((item) => (
    <div key={item.label} className="px-4 py-2.5">
      <p className="font-mono text-sm font-semibold">{item.value}</p>
      <p className="text-[10px] uppercase text-slate-500">{item.label}</p>
    </div>
  ))}
</div>`,
      },
    ],
    fullCode: `"use client";

import { useMemo } from "react";

import { Map } from "@/components/ui/map";
import { FlightRoutes, getAirportInfo } from "@/components/ui/flight";

const FLIGHTS = [
  { from: "TPE", to: "HND", date: "2026-01-09" },
  { from: "HND", to: "TPE", date: "2026-01-14" },
  { from: "TPE", to: "ICN", date: "2026-03-02" },
  { from: "ICN", to: "TPE", date: "2026-03-06" },
  { from: "TPE", to: "SIN", date: "2026-04-18" },
  { from: "SIN", to: "BKK", date: "2026-04-23" },
  { from: "BKK", to: "TPE", date: "2026-04-27" },
  { from: "TPE", to: "SFO", date: "2026-06-11" },
  { from: "SFO", to: "JFK", date: "2026-06-15" },
  { from: "JFK", to: "TPE", date: "2026-06-24" },
  { from: "TPE", to: "KIX", date: "2026-09-04" },
  { from: "KIX", to: "TPE", date: "2026-09-08" },
];

function haversineKm(a: [number, number], b: [number, number]) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function computeStats(flights: { from: string; to: string }[]) {
  const airports = new Set<string>();
  const countries = new Set<string>();
  let distanceKm = 0;

  for (const flight of flights) {
    const from = getAirportInfo(flight.from);
    const to = getAirportInfo(flight.to);
    if (!from || !to) continue;
    airports.add(from.code).add(to.code);
    countries.add(from.country);
    countries.add(to.country);
    distanceKm += haversineKm(
      [from.longitude, from.latitude],
      [to.longitude, to.latitude],
    );
  }

  return {
    flights: flights.length,
    airports: airports.size,
    countries: countries.size,
    distanceKm: Math.round(distanceKm),
  };
}

export function FlightHistoryMap() {
  const stats = useMemo(() => computeStats(FLIGHTS), []);

  const items = [
    { label: "Flights", value: String(stats.flights) },
    { label: "Airports", value: String(stats.airports) },
    { label: "Countries", value: String(stats.countries) },
    { label: "Distance", value: \`\${stats.distanceKm.toLocaleString()} km\` },
  ];

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl">
      <Map center={[178, 34]} zoom={1.6} renderWorldCopies>
        <FlightRoutes routes={FLIGHTS} showAirports showLabel width={1.75} />
      </Map>
      <div className="absolute bottom-4 left-4 grid grid-cols-4 divide-x rounded-xl border bg-white/95 shadow-sm backdrop-blur">
        {items.map((item) => (
          <div key={item.label} className="px-4 py-2.5">
            <p className="font-mono text-sm font-semibold">{item.value}</p>
            <p className="mt-0.5 text-[10px] uppercase text-slate-500">
              {item.label}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}`,
  },
  {
    slug: "day-night-flight-map",
    title: "Show Day, Night and In-Flight Sunrise on a React Flight Map",
    navTitle: "Day & Night Flight Map",
    description:
      "Shade the night side of the world with DayNightTerminator and mark where a red-eye flight sees the sun rise or set — with the time after takeoff and which window to look out of.",
    intro:
      "Long-haul and overnight flights cross the day/night line, often more than once. DayNightTerminator shades the night side of the Earth for any moment, and FlightRoute's sunEvents option takes a departure time and a duration and marks every sunrise and sunset along the route. Move the map's clock with the flight and the aircraft meets the line exactly at the marker.",
    keywords: [
      "day night terminator react",
      "day night map maplibre",
      "sunrise on flight",
      "red-eye flight sunrise map",
      "which side of the plane sunrise",
    ],
    components: [
      { name: "DayNightTerminator", href: "/docs/flight#day-night-terminator" },
      { name: "FlightRoute", href: "/docs/flight#flight-route" },
    ],
    installItem: "@flightcn/flight",
    demo: DayNightFlightDemo,
    demoNote:
      "The night shade follows the clock of the flight: scrub the timeline and the aircraft crosses the line at each sunrise and sunset marker. Schedules are illustrative.",
    steps: [
      {
        title: "Shade the night side",
        body: "DayNightTerminator computes where the sun is overhead at a given moment and fills the hemisphere facing away from it. Civil, nautical and astronomical twilight are drawn as progressively darker bands, so the edge reads as dusk rather than a hard line.\n\nRender it before your routes so it sits underneath them. Leave time out and it follows the current time, refreshing every minute.",
        code: `import { Map } from "@/components/ui/map";
import { DayNightTerminator } from "@/components/ui/flight";

export function WorldNow() {
  return (
    <Map center={[150, 25]} zoom={1.4} renderWorldCopies>
      {/* No time prop: tracks the current time */}
      <DayNightTerminator />
    </Map>
  );
}`,
      },
      {
        title: "Mark sunrise and sunset on a route",
        body: "Give FlightRoute a sunEvents option with the departure time and the time in the air. It samples the great circle as the aircraft would fly it, finds each moment the sun crosses the horizon, and drops a marker there with the time after takeoff and the side of the aircraft the sun is on.\n\nLeave durationMinutes out and it uses the same distance-based estimate as the route tooltip. By default the horizon is the standard sunrise definition (-0.833°); pass horizon: -4 to match what passengers see from cruising altitude, a few minutes earlier.",
        code: `<FlightRoute
  from="TPE"
  to="LAX"
  showAirports
  showLabel
  sunEvents={{
    departure: "2026-12-17T15:40:00Z", // 23:40 in Taipei
    durationMinutes: 690,
  }}
/>`,
      },
      {
        title: "Move the clock with the flight",
        body: "Drive the terminator's time and the route's animation progress from the same value. Because both use the same sun model, the aircraft crosses the night edge right where the sunrise marker sits.",
        code: `const departure = new Date("2026-12-17T15:40:00Z").getTime();
const durationMinutes = 690;
const [progress, setProgress] = useState(0.35);
const time = departure + progress * durationMinutes * 60_000;

<Map center={[180, 30]} zoom={1.5} renderWorldCopies>
  <DayNightTerminator time={time} />
  <FlightRoute
    from="TPE"
    to="LAX"
    animate={{ progress }}
    sunEvents={{ departure, durationMinutes }}
  />
</Map>`,
      },
      {
        title: "Use the events in your own UI",
        body: 'onEventsChange hands you the computed events, so you can list them beside the map or mark them on a timeline. Outside the map, getRouteSunEvents returns the same data for any two airports, which is handy for a seat-picker hint or an itinerary card. It comes from the flight module, which is marked "use client", so call it from a Client Component. To compute events on the server, pass your own great-circle path to getFlightSunEvents from flight-sun, which has no "use client".',
        code: `import { getRouteSunEvents } from "@/components/ui/flight";

const events = getRouteSunEvents("LHR", "SIN", {
  departure: "2026-12-17T21:10:00Z",
  durationMinutes: 770,
});
// [{ type: "sunrise", minutesAfterDeparture: 351, side: "left",
//    coordinates: [64.1, 40.5], progress: 0.46, time: Date }]`,
      },
    ],
    fullCode: `"use client";

import { useEffect, useState } from "react";

import { Map } from "@/components/ui/map";
import {
  DayNightTerminator,
  FlightRoute,
  type SunEvent,
} from "@/components/ui/flight";

const FLIGHT = {
  from: "TPE",
  to: "LAX",
  departure: "2026-12-17T15:40:00Z",
  durationMinutes: 690,
};

function formatElapsed(minutes: number) {
  const total = Math.round(minutes);
  return \`\${Math.floor(total / 60)}h \${String(total % 60).padStart(2, "0")}m\`;
}

export function DayNightFlightMap() {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [events, setEvents] = useState<SunEvent[]>([]);

  const departure = new Date(FLIGHT.departure).getTime();
  const elapsed = progress * FLIGHT.durationMinutes;
  const time = departure + elapsed * 60_000;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + 0.004))),
      60,
    );
    return () => clearInterval(timer);
  }, [playing]);

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl">
      <Map center={[180, 30]} zoom={1.5} renderWorldCopies>
        <DayNightTerminator time={time} />
        <FlightRoute
          from={FLIGHT.from}
          to={FLIGHT.to}
          showAirports
          showLabel
          animate={{ progress }}
          sunEvents={{
            departure: FLIGHT.departure,
            durationMinutes: FLIGHT.durationMinutes,
            onEventsChange: setEvents,
          }}
        />
      </Map>
      <div className="absolute bottom-4 left-4 w-[360px] rounded-xl border bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur">
        <div className="flex justify-between font-mono text-xs">
          <span>{formatElapsed(elapsed)} after takeoff</span>
          <span>{new Date(time).toISOString().slice(11, 16)} UTC</span>
        </div>
        <input
          type="range"
          aria-label="Flight progress"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(event) => {
            setPlaying(false);
            setProgress(Number(event.target.value) / 1000);
          }}
          className="mt-2 w-full"
        />
        <p className="mt-1 text-xs text-slate-500">
          {events
            .map(
              (event) =>
                \`\${event.type === "sunrise" ? "Sunrise" : "Sunset"} at \${formatElapsed(event.minutesAfterDeparture)} on the \${event.side}\`,
            )
            .join(" · ")}
        </p>
      </div>
    </div>
  );
}`,
  },
  {
    slug: "jet-stream-flight-map",
    title: "Show the Jet Stream and Tailwinds on a React Flight Map",
    navTitle: "Jet Stream Flight Map",
    description:
      "Draw live 250 hPa jet-stream winds on a React flight map with JetStreamLayer, and show why the eastbound leg is faster: outbound and return tailwind or headwind with the estimated time difference.",
    intro:
      "A great-circle line looks the same in both directions, yet TPE to NRT is often an hour shorter than the way back. The reason is the jet stream, a river of wind near cruising altitude. JetStreamLayer fetches the 250 hPa wind from Open-Meteo's public GFS forecast, with no API key, and draws it as speed shading with moving streamlines. FlightRoute's windsAloft option samples the same wind along the route and puts the tailwind, headwind and time difference in its tooltip.",
    keywords: [
      "jet stream map react",
      "wind map maplibre",
      "tailwind headwind flight time",
      "why are eastbound flights faster",
      "open-meteo 250 hPa wind",
    ],
    components: [
      { name: "JetStreamLayer", href: "/docs/flight#jet-stream-layer" },
      { name: "FlightRoute", href: "/docs/flight#flight-route" },
    ],
    installItem: "@flightcn/flight",
    demo: JetStreamFlightDemo,
    demoNote:
      "Live GFS forecast for the current hour. Hover the route for the tooltip. Times are cruise at 480 kt over the great circle; real return flights route around the jet core, so read the difference as an upper bound.",
    steps: [
      {
        title: "Draw the jet stream",
        body: "JetStreamLayer requests the wind on a grid over bounds and shades it by speed: clear below 50 kt, then blue through violet to rose at 200 kt, so only the jet itself stands out. Streamline particles drift with the wind on a canvas over the map and stay anchored to the ground as you pan.\n\nOpen-Meteo counts every grid point against its free daily quota, so keep bounds to the area you show. The default grid is about 300 points. Let east pass 180 to cross the date line.",
        code: `import { Map } from "@/components/ui/map";
import { JetStreamLayer } from "@/components/ui/flight";

export function PacificJetStream() {
  return (
    <Map center={[170, 35]} zoom={2} renderWorldCopies>
      {/* [west, south, east, north]: 105°E to 110°W */}
      <JetStreamLayer bounds={[105, 5, 250, 65]} />
    </Map>
  );
}`,
      },
      {
        title: "Add tailwind and headwind to the route",
        body: "Pass windsAloft to FlightRoute. It samples ten points along the great circle, splits the wind at each into the component along the aircraft's heading, and times both legs at a 480 kt cruise. Hover the route and the tooltip shows each leg's mean tailwind or headwind, its time, and how much longer the return takes.",
        code: `<FlightRoute
  from="TPE"
  to="NRT"
  tripType="round-trip"
  showAirports
  showLabel
  windsAloft
/>`,
      },
      {
        title: "Use the numbers in your own UI",
        body: "onWindsChange hands you the outbound and return summaries, including every sample, so you can show them beside the map. Outside React, compareRouteWinds returns the same comparison for any two points.",
        code: `import { compareRouteWinds } from "@/components/ui/flight";

const { outbound, inbound, differenceMinutes } = await compareRouteWinds(
  [121.23, 25.08], // TPE
  [140.39, 35.77], // NRT
);
// outbound.meanAlongTrack: 128 (kt tailwind)
// inbound.meanAlongTrack: -128 (kt headwind)
// differenceMinutes: 85`,
      },
    ],
    fullCode: `"use client";

import { useState } from "react";

import { Map } from "@/components/ui/map";
import {
  FlightRoute,
  JetStreamLayer,
  type RouteWindComparison,
} from "@/components/ui/flight";

function formatMinutes(minutes: number) {
  const total = Math.round(Math.abs(minutes));
  return \`\${Math.floor(total / 60)}h \${String(total % 60).padStart(2, "0")}m\`;
}

export function JetStreamFlightMap() {
  const [winds, setWinds] = useState<RouteWindComparison | null>(null);

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl">
      <Map center={[132, 30]} zoom={3.2} renderWorldCopies>
        <JetStreamLayer bounds={[105, 5, 165, 52]} />
        <FlightRoute
          from="TPE"
          to="NRT"
          tripType="round-trip"
          showAirports
          showLabel
          windsAloft={{ onWindsChange: setWinds }}
        />
      </Map>
      {winds && (
        <div className="absolute bottom-4 left-4 rounded-xl border bg-white/95 px-3 py-2 font-mono text-xs shadow-sm">
          <p>
            TPE → NRT: {Math.round(winds.outbound.meanAlongTrack)} kt,{" "}
            {formatMinutes(winds.outbound.windMinutes)}
          </p>
          <p>
            NRT → TPE: {Math.round(winds.inbound.meanAlongTrack)} kt,{" "}
            {formatMinutes(winds.inbound.windMinutes)}
          </p>
          <p>Return takes {formatMinutes(winds.differenceMinutes)} longer</p>
        </div>
      )}
    </div>
  );
}`,
  },
  {
    slug: "window-seat-guide",
    title: "Build a Window Seat Guide: Which Side of the Plane to Sit On",
    navTitle: "Window Seat Guide",
    description:
      "Tell passengers which window to look out of: WindowViewGuide marks sunrise, sunset, landmarks passed in daylight and aurora stretches along a timed flight, then recommends seat A or K.",
    intro:
      "Which side should you sit on to see Mt Fuji, the sunrise or the northern lights? WindowViewGuide flies the great circle at a departure time and speed, works out the bearing of the sun, nearby landmarks and the auroral oval relative to the aircraft's heading, and puts each one in the left or right window. It all runs in the browser with no API.",
    keywords: [
      "which side of the plane to sit",
      "window seat guide",
      "see mt fuji from plane",
      "sunrise side of plane",
      "northern lights from plane",
    ],
    components: [
      { name: "WindowViewGuide", href: "/docs/flight#window-view-guide" },
      { name: "FlightRoute", href: "/docs/flight#flight-route" },
      { name: "DayNightTerminator", href: "/docs/flight#day-night-terminator" },
    ],
    installItem: "@flightcn/flight",
    demo: WindowViewGuideDemo,
    demoNote:
      "Move the departure time and watch the sunrise, landmarks and recommended side change. Click an event to jump the aircraft there. Schedules are illustrative.",
    steps: [
      {
        title: "Add the guide to a route",
        body: "Render WindowViewGuide next to a FlightRoute with the same airports and a departure time. It marks each event where the aircraft is when it happens, with the time after takeoff and an L or R badge, and draws a panel with the timeline and the recommended seat.\n\nLeave durationMinutes out and it estimates the time from the great-circle distance at speedKmh (850 km/h by default).",
        code: `import { Map } from "@/components/ui/map";
import { FlightRoute, WindowViewGuide } from "@/components/ui/flight";

export function TpeNrtSeatGuide() {
  return (
    <Map center={[130, 30]} zoom={3}>
      <FlightRoute from="TPE" to="NRT" showAirports />
      <WindowViewGuide
        from="TPE"
        to="NRT"
        departure="2026-12-19T00:30:00Z" // 08:30 in Taipei
        durationMinutes={190}
      />
    </Map>
  );
}`,
      },
      {
        title: "How left and right are decided",
        body: "For each target the guide takes its compass bearing from the aircraft and subtracts the heading. Between 0° and 180° it is out the right window, otherwise the left. A landmark the route passes right over counts for both sides.\n\nSunrise and sunset reuse the day/night sun model. Landmarks are kept only when the closest approach is within maxLandmarkDistanceKm (150 km by default) and the sun is up there at that moment. Aurora is flagged on stretches where the sky is dark (sun below -12°) and the geomagnetic latitude is 60° or more; the auroral oval sits near 67°, so the guide looks poleward below it and equatorward above it.",
      },
      {
        title: "Bring your own landmarks and seat letters",
        body: "The built-in WINDOW_VIEW_LANDMARKS list covers well-known mountains, volcanoes, ranges and ice sheets. Pass landmarks to replace it or extend it. Large features take a radiusKm, so the distance is measured to their edge.\n\nThe recommendation scores each side (sunrise and sunset 2, landmarks their weight, aurora 2 plus its hours) and returns the seat letter for the winner. A and K fit most widebodies; pass seatLetters for a narrowbody's A and F.",
        code: `import {
  WINDOW_VIEW_LANDMARKS,
  WindowViewGuide,
  type WindowViewLandmark,
} from "@/components/ui/flight";

const landmarks: WindowViewLandmark[] = [
  ...WINDOW_VIEW_LANDMARKS,
  { id: "taipei-101", name: "Taipei 101", coordinates: [121.5645, 25.034], kind: "city", weight: 2 },
];

<WindowViewGuide
  from="KHH"
  to="TPE"
  departure="2026-12-19T01:00:00Z"
  landmarks={landmarks}
  seatLetters={{ left: "A", right: "F" }}
/>`,
      },
      {
        title: "Put the timeline next to the map",
        body: "Set panel={false} and use onGuideChange to render WindowViewTimeline wherever you like, such as below the map on a phone. Pass progress to draw the aircraft's position on the track, and onSelectEvent to jump to an event. Outside React, getRouteWindowView returns the same data for a seat-map hint or a booking email.",
        code: `import { getRouteWindowView } from "@/components/ui/flight";

const guide = getRouteWindowView("SFO", "LHR", {
  departure: "2026-12-19T23:00:00Z",
  durationMinutes: 630,
});
guide?.recommendedSeat; // "K"
guide?.events.map((event) => [event.kind, event.side]);
// [["sunset", "left"], ["aurora", "right"], ["sunrise", "right"]]`,
      },
    ],
    fullCode: `"use client";

import { useState } from "react";

import { Map } from "@/components/ui/map";
import {
  FlightRoute,
  WindowViewGuide,
  WindowViewTimeline,
  type WindowViewGuideResult,
} from "@/components/ui/flight";

const FLIGHT = {
  from: "SFO",
  to: "LHR",
  departure: "2026-12-19T23:00:00Z",
  durationMinutes: 630,
};

export function WindowSeatGuide() {
  const [progress, setProgress] = useState(0);
  const [guide, setGuide] = useState<WindowViewGuideResult | null>(null);

  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
      <div className="h-[420px] overflow-hidden rounded-xl">
        <Map center={[-60, 55]} zoom={1.8}>
          <FlightRoute
            from={FLIGHT.from}
            to={FLIGHT.to}
            showAirports
            animate={{ progress }}
          />
          <WindowViewGuide
            {...FLIGHT}
            progress={progress}
            panel={false}
            onGuideChange={setGuide}
          />
        </Map>
      </div>
      <div className="space-y-3">
        <input
          type="range"
          aria-label="Flight progress"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(event) => setProgress(Number(event.target.value) / 1000)}
          className="w-full"
        />
        {guide && (
          <WindowViewTimeline
            guide={guide}
            progress={progress}
            onSelectEvent={(event) => setProgress(event.progress)}
          />
        )}
      </div>
    </div>
  );
}`,
  },
  {
    slug: "etops-diversion-map",
    title: "Draw ETOPS Diversion Areas for Twin-Engine Flights in React",
    navTitle: "ETOPS Diversion Map",
    description:
      "Show where a twin-engine flight can and cannot reach a diversion airport in time. EtopsLayer draws ETOPS 60, 120, 180 or 330-minute circles around alternates, flags the stretches of a route beyond the limit, and shows the nearest alternate as you hover.",
    intro:
      "A great-circle line hides the rule that shapes every oceanic twin-engine flight: an A350, 787, 777 or A321XLR must stay within a set flying time of a diversion airport on one engine. ETOPS approvals set that time at 60, 120, 180 or 330 minutes. EtopsLayer turns it into circles around each alternate, checks a route against them, and colors the parts that fall outside. Everything is computed in the browser from flightcn's airport list, with no API.",
    keywords: [
      "etops map",
      "etops 180 map",
      "etops react component",
      "twin engine diversion airport map",
      "maplibre etops layer",
      "extended range twin operations visualization",
    ],
    components: [
      { name: "EtopsLayer", href: "/docs/flight#etops-layer" },
      { name: "FlightAirport", href: "/docs/flight#flight-airport" },
    ],
    installItem: "@flightcn/flight",
    demo: EtopsDiversionDemo,
    demoNote:
      "Switch ETOPS levels to see the red stretches grow or vanish. Hover the route, or drag the slider, to see the nearest alternate and the one-engine diversion time. Distances are in still air at 420 knots, so this is a visual approximation, not flight planning.",
    steps: [
      {
        title: "Draw the circles",
        body: "Each circle is the area an aircraft can reach from an alternate within the ETOPS time on one engine: minutes ÷ 60 × one-engine cruise speed. At the default 420 knots, ETOPS 120 is about 1,560 km and ETOPS 180 about 2,330 km.\n\nPass your alternates as IATA codes, [longitude, latitude] pairs, or { name, coordinates } for airfields that are not in the airport list. Leave them out and the layer uses ETOPS_ALTERNATES, a global spread of common oceanic and polar alternates.",
        code: `import { Map } from "@/components/ui/map";
import { EtopsLayer } from "@/components/ui/flight";

export function NorthPacificAlternates() {
  return (
    <Map projection={{ type: "globe" }} center={[-170, 45]} zoom={1.6}>
      <EtopsLayer
        etopsMinutes={180}
        speedKnots={420}
        alternates={[
          "ANC",
          "HNL",
          "NRT",
          "CTS",
          { name: "CDB", coordinates: [-162.7254, 55.2056] },
          { name: "SYA", coordinates: [174.1136, 52.7123] },
        ]}
      />
    </Map>
  );
}`,
      },
      {
        title: "Check a route",
        body: 'Add from and to and the layer samples the great circle, finds the nearest alternate at each point, and draws the route in red wherever that diversion would take longer than the ETOPS time. The route\'s own origin and destination count as alternates too; turn that off with includeEndpoints={false}.\n\ncircles="route" draws only the circles of the alternates the route actually leans on, which keeps the map readable with a long alternate list.',
        code: `<EtopsLayer
  from="TPE"
  to="SFO"
  etopsMinutes={120}
  circles="route"
/>`,
      },
      {
        title: "Read the diversion as you hover",
        body: "Hovering the route shows the nearest alternate, the one-engine flying time to it and the distance, with a dashed line to the airport and its circle outlined. On touch screens, or to drive it from your own UI, pass progress (0 to 1) to pin the readout to a point along the route.",
        code: `const [progress, setProgress] = useState(0.5);

<EtopsLayer from="SYD" to="SCL" etopsMinutes={180} progress={progress} />
<input
  type="range"
  min={0}
  max={1}
  step={0.001}
  value={progress}
  onChange={(event) => setProgress(Number(event.target.value))}
/>`,
      },
      {
        title: "Use the analysis in your own UI",
        body: "onAnalysisChange hands you the result, or null once the route is removed: every sample with its nearest alternate and diversion time, the stretches beyond the limit, the worst point and whether the route is within the limit throughout. analyzeEtopsRoute returns the same data outside a map, for a table or a test. It ships in the client-side flight module, so call it from client code rather than a Server Component.",
        code: `import { analyzeEtopsRoute } from "@/components/ui/flight";

const analysis = analyzeEtopsRoute("SYD", "SCL", { etopsMinutes: 180 });
analysis.compliant; // false
analysis.worst?.nearest?.name; // "CHC"
analysis.exceedances;
// [{ startProgress: 0.38, endProgress: 0.79, lengthKm: 4752, maxDiversionMinutes: 318 }]`,
      },
    ],
    fullCode: `"use client";

import { useState } from "react";

import { Map } from "@/components/ui/map";
import {
  ETOPS_LEVELS,
  EtopsLayer,
  FlightAirport,
  type EtopsRouteAnalysis,
} from "@/components/ui/flight";

const ROUTE = { from: "TPE", to: "SFO" };

export function EtopsDiversionMap() {
  const [etopsMinutes, setEtopsMinutes] = useState(120);
  const [progress, setProgress] = useState(0.5);
  const [analysis, setAnalysis] = useState<EtopsRouteAnalysis | null>(null);

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl">
      <Map center={[-175, 42]} zoom={1.8} renderWorldCopies>
        <EtopsLayer
          from={ROUTE.from}
          to={ROUTE.to}
          etopsMinutes={etopsMinutes}
          circles="route"
          progress={progress}
          onAnalysisChange={setAnalysis}
        />
        <FlightAirport code={ROUTE.from} />
        <FlightAirport code={ROUTE.to} />
      </Map>
      <div className="absolute top-3 left-3 flex gap-1.5">
        {ETOPS_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            onClick={() => setEtopsMinutes(level)}
            className={
              level === etopsMinutes
                ? "rounded-full bg-slate-950 px-2.5 py-1 text-xs text-white"
                : "rounded-full border bg-white px-2.5 py-1 text-xs"
            }
          >
            ETOPS {level}
          </button>
        ))}
      </div>
      <div className="absolute bottom-4 left-4 w-[320px] rounded-lg border bg-white/95 px-3 py-2 font-mono text-xs shadow-sm">
        {analysis && (
          <p>
            {analysis.compliant
              ? \`Within ETOPS \${etopsMinutes} all the way\`
              : \`\${Math.round(analysis.outsideShare * 100)}% of the route is beyond \${etopsMinutes} min\`}
          </p>
        )}
        <input
          type="range"
          aria-label="Point along the route"
          min={0}
          max={1}
          step={0.001}
          value={progress}
          onChange={(event) => setProgress(Number(event.target.value))}
          className="mt-2 w-full"
        />
      </div>
    </div>
  );
}`,
  },
  {
    slug: "airspace-avoidance-map",
    title:
      "Compare the Great Circle with the Detour Around Closed Airspace in React",
    navTitle: "Airspace Detours",
    description:
      "Show why a flight can't fly the shortest route. AirspaceAvoidanceLayer draws the ideal great circle, the detour around closed airspace such as Russia and Ukraine, and the extra distance, flying time and fuel.",
    intro:
      "Since 2022 most flights between Europe and East Asia can't fly the great circle: Russian, Ukrainian and Belarusian airspace is closed to them, so TPE → LHR swings south over Central Asia and the Caucasus, and HEL → NRT crosses the Arctic to the Bering Strait. AirspaceAvoidanceLayer draws both lines over the closed zones and works out what the detour costs. It finds the shortest way around the polygons on the sphere, in the browser, with no API.",
    keywords: [
      "russian airspace closure map",
      "flight detour map react",
      "great circle vs actual route",
      "airspace avoidance route",
      "closed airspace polygon maplibre",
      "europe asia flight route detour",
    ],
    components: [
      {
        name: "AirspaceAvoidanceLayer",
        href: "/docs/flight#airspace-avoidance-layer",
      },
      { name: "FlightAirport", href: "/docs/flight#flight-airport" },
    ],
    installItem: "@flightcn/flight",
    demo: AirspaceAvoidanceDemo,
    demoNote:
      "Pick a route and open or close airspace to watch the detour move. Zones are simplified country borders, and time and fuel assume 480 knots and 6 t/h in still air, so this is a visual approximation, not flight planning.",
    steps: [
      {
        title: "Draw the great circle and the detour",
        body: 'Give the layer an origin and a destination. It draws the closed zones as translucent polygons, the great circle as a dashed line and the shortest route that stays out of every zone as a solid one, with the extra distance, time and fuel on the detour.\n\nWithout zones it closes Russia, Ukraine and Belarus. The built-in zones are "russia", "ukraine", "belarus", "north-korea" and "iran", simplified from Natural Earth borders; AIRSPACE_ZONES has their polygons.',
        code: `import { Map } from "@/components/ui/map";
import { AirspaceAvoidanceLayer, FlightAirport } from "@/components/ui/flight";

export function TaipeiLondonDetour() {
  return (
    <Map projection={{ type: "globe" }} center={[62, 44]} zoom={1.55}>
      <AirspaceAvoidanceLayer
        from="TPE"
        to="LHR"
        zones={["russia", "ukraine", "belarus"]}
      />
      <FlightAirport code="TPE" />
      <FlightAirport code="LHR" />
    </Map>
  );
}`,
      },
      {
        title: "Bring your own airspace",
        body: "zones also takes GeoJSON: a Polygon or MultiPolygon, a Feature, or a whole FeatureCollection, with the name read from properties.name. Mix them with the built-in ids. Only outer rings count; holes are ignored.\n\nmarginKm moves each corner of the detour that far outward from its border vertex, 25 km by default, a little more than the 12-nautical-mile territorial limit. The legs between corners only avoid crossing the border, so they can pass closer.",
        code: `import {
  AirspaceAvoidanceLayer,
  type AirspaceZoneInput,
} from "@/components/ui/flight";

const conflictZone: AirspaceZoneInput = {
  type: "Feature",
  properties: { name: "Conflict zone" },
  geometry: {
    type: "Polygon",
    coordinates: [[[34, 29], [48, 29], [48, 38], [34, 38], [34, 29]]],
  },
};

<AirspaceAvoidanceLayer
  from="DXB"
  to="LHR"
  zones={["russia", "ukraine", conflictZone]}
  marginKm={40}
/>`,
      },
      {
        title: "Estimate time and fuel",
        body: "The extra minutes come from the extra distance at cruiseSpeedKnots, 480 by default, and the fuel from those minutes at fuelBurnKgPerHour, 6,000 kg/h by default, about a 787-9 or A350-900. Set them for your aircraft. CO₂ is 3.16 kg per kg of fuel.",
        code: `<AirspaceAvoidanceLayer
  from="HEL"
  to="NRT"
  cruiseSpeedKnots={488}
  fuelBurnKgPerHour={7500} // 777-300ER
/>`,
      },
      {
        title: "Use the analysis in your own UI",
        body: "onAnalysisChange hands you the numbers: both distances and flying times, the extra distance, time, fuel and CO₂, the zones the great circle crosses, and the detour's turn points. analyzeAirspaceAvoidance returns the same data outside a map, for a table or a test. Zones that contain the origin or destination are left out, since the flight can't avoid them, and listed in ignoredZones.",
        code: `import { analyzeAirspaceAvoidance } from "@/components/ui/flight";

const detour = analyzeAirspaceAvoidance("TPE", "LHR");
detour.greatCircleKm; // 9783
detour.routeKm; // 10737
detour.extraMinutes; // 64
detour.blockedBy.map((zone) => zone.name); // ["Russia"]`,
      },
    ],
    fullCode: `"use client";

import { useState } from "react";

import { Map } from "@/components/ui/map";
import {
  AIRSPACE_ZONES,
  AirspaceAvoidanceLayer,
  FlightAirport,
  formatAirspaceMinutes,
  type AirspaceAvoidanceAnalysis,
  type AirspaceZoneId,
} from "@/components/ui/flight";

const ROUTE = { from: "TPE", to: "LHR" };
const ZONE_IDS: AirspaceZoneId[] = ["russia", "ukraine", "belarus", "iran"];

export function AirspaceDetourMap() {
  const [closed, setClosed] = useState<AirspaceZoneId[]>([
    "russia",
    "ukraine",
    "belarus",
  ]);
  const [analysis, setAnalysis] = useState<AirspaceAvoidanceAnalysis | null>(
    null,
  );

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl">
      <Map projection={{ type: "globe" }} center={[62, 44]} zoom={1.55}>
        <AirspaceAvoidanceLayer
          from={ROUTE.from}
          to={ROUTE.to}
          zones={closed}
          onAnalysisChange={setAnalysis}
        />
        <FlightAirport code={ROUTE.from} />
        <FlightAirport code={ROUTE.to} />
      </Map>
      <div className="absolute top-3 left-3 flex gap-1.5">
        {ZONE_IDS.map((zoneId) => (
          <button
            key={zoneId}
            type="button"
            aria-pressed={closed.includes(zoneId)}
            onClick={() =>
              setClosed((current) =>
                current.includes(zoneId)
                  ? current.filter((item) => item !== zoneId)
                  : [...current, zoneId],
              )
            }
            className={
              closed.includes(zoneId)
                ? "rounded-full bg-red-600 px-2.5 py-1 text-xs text-white"
                : "rounded-full border bg-white px-2.5 py-1 text-xs"
            }
          >
            {AIRSPACE_ZONES[zoneId].name}
          </button>
        ))}
      </div>
      {analysis && (
        <div className="absolute bottom-4 left-4 rounded-lg border bg-white/95 px-3 py-2 font-mono text-xs shadow-sm">
          <p>
            Great circle {Math.round(analysis.greatCircleKm).toLocaleString()}{" "}
            km · flown {Math.round(analysis.routeKm).toLocaleString()} km
          </p>
          <p className="font-semibold">
            +{Math.round(analysis.extraKm).toLocaleString()} km · +
            {formatAirspaceMinutes(analysis.extraMinutes)} · +
            {(analysis.extraFuelKg / 1000).toFixed(1)} t fuel
          </p>
        </div>
      )}
    </div>
  );
}`,
  },
  {
    slug: "flight-time-zones",
    title:
      "Show Local Arrival Time, Time Difference and Jet Lag Tips for a Flight in React",
    navTitle: "Time Zones & Arrival Time",
    description:
      "Tell passengers what time they land, how far the clock moves and when to sleep: FlightTimeZoneStrip shows local departure and arrival times, every time zone and the date line along the route, and jet lag tips.",
    intro:
      "The first question about any long flight is what time it lands — in local time, on which day. FlightTimeZoneStrip answers it from a departure time and a duration: it looks up each airport's time zone, handles daylight saving time through the browser's Intl data, and lays the route's time zone boundaries and date line along a strip with the stretch that is night at the destination. FlightTimeZoneCrossings marks the same boundaries on the map.",
    keywords: [
      "flight arrival time local time react",
      "time zone difference flight",
      "international date line map",
      "jet lag calculator",
      "flight time zones component",
    ],
    components: [
      { name: "FlightTimeZoneStrip", href: "/docs/flight#flight-time-zones" },
      {
        name: "FlightTimeZoneCrossings",
        href: "/docs/flight#flight-time-zones",
      },
      { name: "FlightRoute", href: "/docs/flight#flight-route" },
    ],
    installItem: "@flightcn/flight",
    demo: TimeZoneFlightDemo,
    demoNote:
      "Pick a flight and scrub it: the strip shows both local clocks as the aircraft crosses each time zone. Schedules are illustrative; tips are rules of thumb, not medical advice.",
    steps: [
      {
        title: "Show local departure and arrival times",
        body: 'Give FlightTimeZoneStrip the two airports, a departure time and the time in the air. A departure string without an offset, like "2026-12-17T23:40", is read as local time at the origin, which is how schedules are printed. A Date, Unix milliseconds or an ISO string with an offset works too.\n\nThe strip shows both local times with their UTC offsets, the time difference, and a badge when you land on another calendar day. Every built-in airport has an IANA time zone, and the offsets come from the browser\'s Intl data, so daylight saving time is right for any date.',
        code: `import { FlightTimeZoneStrip } from "@/components/ui/flight";

<FlightTimeZoneStrip
  from="TPE"
  to="LAX"
  departure="2026-12-17T23:40" // local time in Taipei
  durationMinutes={690}
/>
// 23:40 Thu, Dec 17 (UTC+8) → 19:10 Thu, Dec 17 (UTC−8)
// Los Angeles is 16h behind Taoyuan · crosses 8 time zones and the date line`,
      },
      {
        title: "Mark the time zones and the date line",
        body: "Between the two clocks, the strip marks every time zone boundary the great circle crosses, labelled with the new UTC offset, and the International Date Line with the day you gain or lose. Over open ocean these are the nautical time zones, 15° wide, which is the legal time at sea; the two ends use the airports' real time zones.\n\nFlightTimeZoneCrossings puts the same marks on the map and draws the date line, bent around the Aleutians, Kiribati, Samoa and Tonga.",
        code: `<Map center={[180, 35]} zoom={1.4} renderWorldCopies>
  <FlightTimeZoneCrossings from="TPE" to="LAX" durationMinutes={690} />
  <FlightRoute from="TPE" to="LAX" showAirports showLabel />
</Map>`,
      },
      {
        title: "Follow the flight",
        body: "Pass progress (0 to 1) and the strip shows the aircraft and what the clock reads at both ends at that moment. Drive FlightRoute's animation from the same value to keep the map and the strip together.",
        code: `const [progress, setProgress] = useState(0.4);

<FlightRoute from="TPE" to="LAX" animate={{ progress }} />
<FlightTimeZoneStrip
  from="TPE"
  to="LAX"
  departure="2026-12-17T23:40"
  durationMinutes={690}
  progress={progress}
/>`,
      },
      {
        title: "Jet lag tips, or your own UI",
        body: "Under the strip are simple tips that follow from the shift: which way to move your bedtime before you fly, when it is night at the destination so you can sleep on board, what to do given the time you land, and roughly how many days it takes to adjust. Hide them with showTips={false}.\n\ngetFlightTimeline returns everything the strip shows as data, so you can build your own itinerary card, translate the tips by their id, or render it on the server.",
        code: `// The helpers module has no "use client", so this also runs on the server.
import { getFlightTimeline } from "@/components/ui/flight-time-zones";

const timeline = getFlightTimeline("LAX", "TPE", {
  departure: "2026-12-17T23:50",
  durationMinutes: 855,
});
timeline.arrival.clock;          // "06:05"
timeline.calendarDayChange;      // 2
timeline.timeDifferenceMinutes;  // 960
timeline.sleepWindow;            // { startClock: "22:00", endClock: "06:05", ... }
timeline.tips.map((tip) => tip.id);
// ["before", "on-board", "arrival", "light", "recovery"]`,
      },
    ],
    fullCode: `"use client";

import { useEffect, useState } from "react";

import { Map } from "@/components/ui/map";
import {
  FlightRoute,
  FlightTimeZoneCrossings,
  FlightTimeZoneStrip,
} from "@/components/ui/flight";

const FLIGHT = {
  from: "TPE",
  to: "LAX",
  departure: "2026-12-17T23:40", // local time at the origin
  durationMinutes: 690,
};

export function FlightTimeZoneMap() {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + 0.003))),
      60,
    );
    return () => clearInterval(timer);
  }, [playing]);

  return (
    <div className="flex flex-col gap-3">
      <div className="h-[380px] overflow-hidden rounded-xl">
        <Map center={[180, 35]} zoom={1.4} renderWorldCopies>
          <FlightTimeZoneCrossings
            from={FLIGHT.from}
            to={FLIGHT.to}
            durationMinutes={FLIGHT.durationMinutes}
          />
          <FlightRoute
            from={FLIGHT.from}
            to={FLIGHT.to}
            showAirports
            showLabel
            animate={{ progress }}
          />
        </Map>
      </div>
      <FlightTimeZoneStrip
        from={FLIGHT.from}
        to={FLIGHT.to}
        departure={FLIGHT.departure}
        durationMinutes={FLIGHT.durationMinutes}
        progress={progress}
      />
      <input
        type="range"
        aria-label="Flight progress"
        min={0}
        max={1000}
        value={Math.round(progress * 1000)}
        onChange={(event) => {
          setPlaying(false);
          setProgress(Number(event.target.value) / 1000);
        }}
      />
    </div>
  );
}`,
  },
  {
    slug: "flight-altitude-profile",
    title:
      "Show a Flight's Altitude Profile and the Terrain Below, Linked to the Map, in React",
    navTitle: "Altitude & Terrain Profile",
    description:
      "Add the vertical view a map can't show: FlightAltitudeProfile draws climb, cruise and descent over the ground below, and hovering it moves the aircraft on the map with its altitude, height above the ground and distance to the top of descent.",
    intro:
      "A route on a map shows where a flight goes, not how high. FlightAltitudeProfile adds the side view under the map: the aircraft's altitude from takeoff to landing, the terrain along the great circle from Open-Meteo's free elevation API, and the top of climb (TOC) and top of descent (TOD). Move the pointer along it and the aircraft on the map follows, with its altitude above sea level, its height above the ground and how far it is to the top of descent.",
    keywords: [
      "flight altitude profile react",
      "vertical flight profile chart",
      "terrain elevation along route",
      "top of descent calculator",
      "open-meteo elevation api",
    ],
    components: [
      {
        name: "FlightAltitudeProfile",
        href: "/docs/flight#flight-altitude-profile",
      },
      {
        name: "FlightAltitudeProfileMarkers",
        href: "/docs/flight#flight-altitude-profile",
      },
      { name: "FlightRoute", href: "/docs/flight#flight-route" },
    ],
    installItem: "@flightcn/flight",
    demo: AltitudeProfileDemo,
    demoNote:
      "Hover or drag the profile, or focus it and use the arrow keys: the aircraft on the map follows. Ground elevation comes live from Open-Meteo; the climb and descent are modelled from typical gradients, not a real flight plan.",
    steps: [
      {
        title: "Draw the profile under the map",
        body: "Give FlightAltitudeProfile the two airports. Without your own altitudes it models a typical flight: a climb of about 3.5 nautical miles per 1,000 ft that is steep at first and levels off at cruise, a level cruise at cruiseAltitudeFt (37,000 ft by default), and a 3° descent, the pilots' 3:1 rule. A short hop that has no room to reach cruise tops out where the climb meets the descent.\n\nThe ground comes from Open-Meteo's elevation API, free and without an API key, at 160 points along the great circle. The runway ends of the profile start from that ground, so a flight into La Paz lands at 13,000 ft.",
        code: `import { FlightAltitudeProfile } from "@/components/ui/flight";

<FlightAltitudeProfile from="KTM" to="PEK" durationMinutes={330} />`,
      },
      {
        title: "Link it to the map",
        body: "Keep progress in state. The profile calls onProgressChange as the pointer moves over it, on drag and touch, and on the arrow keys; FlightRoute's animate={{ progress }} puts the aircraft at the same point on the map. Both measure progress by distance along the great circle, so they line up.\n\nFlightAltitudeProfileMarkers marks TOC and TOD on the map and tags the aircraft with its altitude. Pass it the profile from onProfileChange and the tag also shows the height above the ground.",
        code: `const [progress, setProgress] = useState(0.4);
const [profile, setProfile] = useState<FlightAltitudeProfileResult | null>(null);

<Map center={[101, 29]} zoom={3}>
  <FlightRoute from="KTM" to="PEK" showAirports animate={{ progress }} />
  <FlightAltitudeProfileMarkers
    from="KTM"
    to="PEK"
    profile={profile}
    progress={progress}
  />
</Map>

<FlightAltitudeProfile
  from="KTM"
  to="PEK"
  progress={progress}
  onProgressChange={setProgress}
  onProfileChange={setProfile}
/>`,
      },
      {
        title: "Bring your own altitudes and terrain",
        body: "Pass altitudes, in feet and evenly spaced from takeoff to landing, to draw a recorded track or a flight plan instead of the model; TOC and TOD are found where it levels off. Pass terrain as an array of meters to use your own elevation data, or terrain={false} to leave the ground out and skip the request.",
        code: `<FlightAltitudeProfile
  from="SFO"
  to="DEN"
  altitudes={recordedTrack.map((point) => point.altitudeFt)}
  terrain={elevationsInMeters} // or "open-meteo" (default), or false
  units="m"
/>`,
      },
      {
        title: "Use the numbers outside React",
        body: 'getFlightAltitudeProfile returns the samples, TOC, TOD, the highest ground under the route and the lowest clearance in cruise. getAltitudeProfileAt reads any point, and fetchRouteTerrain loads the ground for a route. The helpers module has no "use client", so it also runs on the server.',
        code: `import {
  fetchRouteTerrain,
  getAltitudeProfileAt,
  getFlightAltitudeProfile,
} from "@/components/ui/flight-altitude-profile";

const terrain = await fetchRouteTerrain("KTM", "PEK");
const profile = getFlightAltitudeProfile("KTM", "PEK", { terrain });

profile.topOfDescent.distanceKm;     // where the descent starts
profile.highestTerrain?.terrainFt;   // the highest ground under the route
const reading = getAltitudeProfileAt(profile, 0.25);
reading.clearanceFt;                 // height above the ground
reading.distanceToDescentKm;         // km left to the top of descent`,
      },
    ],
    fullCode: `"use client";

import { useState } from "react";

import { Map } from "@/components/ui/map";
import {
  FlightAltitudeProfile,
  FlightAltitudeProfileMarkers,
  FlightRoute,
  type FlightAltitudeProfileResult,
} from "@/components/ui/flight";

const FLIGHT = { from: "KTM", to: "PEK", durationMinutes: 330 };

export function FlightAltitudeProfileMap() {
  const [progress, setProgress] = useState(0.3);
  const [profile, setProfile] = useState<FlightAltitudeProfileResult | null>(
    null,
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="h-[380px] overflow-hidden rounded-xl">
        <Map center={[101, 29]} zoom={3}>
          <FlightRoute
            from={FLIGHT.from}
            to={FLIGHT.to}
            showAirports
            showLabel
            animate={{ progress }}
          />
          <FlightAltitudeProfileMarkers
            from={FLIGHT.from}
            to={FLIGHT.to}
            profile={profile}
            progress={progress}
          />
        </Map>
      </div>
      <FlightAltitudeProfile
        from={FLIGHT.from}
        to={FLIGHT.to}
        durationMinutes={FLIGHT.durationMinutes}
        progress={progress}
        onProgressChange={setProgress}
        onProfileChange={setProfile}
      />
    </div>
  );
}`,
  },
  {
    slug: "flight-chase-camera",
    title: "Follow a Flight with a Cinematic 3D Globe Camera in React",
    navTitle: "3D Chase Camera",
    description:
      "Turn a flight replay into a movie shot: FlightChaseCamera follows the aircraft on a MapLibre globe from behind the tail, in orbit, or low and looking ahead, and hands the camera back the moment the user drags the map.",
    intro:
      "A flight drawn on a flat overview tells you where it goes; a camera that rides along tells you what it feels like. FlightChaseCamera is a controller you drop inside <Map>: give it the same route and progress as the aircraft and it keeps the camera on it, turning with the heading and easing every move so playback looks smooth. It draws nothing itself, so it works with FlightTracker, FlightRoute's animation or a live AircraftTrail.",
    keywords: [
      "maplibre follow camera react",
      "3d globe flight animation",
      "chase camera map",
      "flight replay cinematic camera",
      "maplibre globe pitch bearing follow",
    ],
    components: [
      { name: "FlightChaseCamera", href: "/docs/flight#flight-chase-camera" },
      { name: "FlightTracker", href: "/docs/flight#flight-tracker" },
    ],
    installItem: "@flightcn/flight",
    demo: ChaseCameraDemo,
    demoNote:
      "Switch between Chase, Orbit and Forward. Drag the map to take the camera, then press Re-lock to follow the aircraft again.",
    steps: [
      {
        title: "Put the camera on the aircraft",
        body: "Render FlightChaseCamera inside a globe Map, next to whatever draws the aircraft, and pass it the same from, to and progress. The camera computes the aircraft's position and heading along the great circle, with the same constant-speed timing FlightTracker and FlightRoute use, so it stays on the plane they draw.\n\nThe default Chase shot sits behind the tail at a 60° tilt and keeps the aircraft a little below the centre, leaving room to see where it is going.",
        code: `import { Map } from "@/components/ui/map";
import { FlightChaseCamera, FlightTracker } from "@/components/ui/flight";

<Map projection={{ type: "globe" }}>
  <FlightTracker from="TPE" to="SFO" progress={progress} />
  <FlightChaseCamera from="TPE" to="SFO" progress={progress} />
</Map>`,
      },
      {
        title: "Pick a shot",
        body: 'mode switches between three shots. "chase" follows behind the tail, "orbit" circles the aircraft at orbitSpeed degrees per second, and "forward" drops low (76° tilt) and looks out to the horizon ahead. Every change is eased with exponential smoothing, set by smoothing in seconds, so a mode switch or a turn never jumps.\n\nzoom, pitch and offset override the mode\'s framing. When the user prefers reduced motion, the orbit holds still.',
        code: `<FlightChaseCamera
  from="TPE"
  to="SFO"
  progress={progress}
  mode="orbit"
  orbitSpeed={8}
  zoom={4.5}
  smoothing={0.6}
/>`,
      },
      {
        title: "Hand the camera back",
        body: "The moment the user drags, rotates or tilts the map, the camera lets go and the lock button turns into Re-lock; pressing it glides back to the aircraft. Wheel and pinch zoom don't release it: they adjust the shot's zoom and keep following.\n\nThe built-in controls show the three modes and the lock. Control mode and locked yourself to drive them from your own UI, or hide the bar with showControls={false}.",
        code: `const [locked, setLocked] = useState(true);
const [mode, setMode] = useState<FlightChaseCameraMode>("chase");

<FlightChaseCamera
  from="TPE"
  to="SFO"
  progress={progress}
  mode={mode}
  onModeChange={setMode}
  locked={locked}
  onLockedChange={setLocked}
/>`,
      },
      {
        title: "Follow a live or recorded position",
        body: "For a live feed or an AircraftTrail replay there is no great circle to follow. Pass position instead, and heading if you have it; without a heading the camera uses the course from the previous position. position takes precedence over from, to and progress.",
        code: `const latest = positions[positions.length - 1];

<Map projection={{ type: "globe" }}>
  <AircraftTrail positions={positions} to="NRT" />
  <FlightChaseCamera
    position={[latest.longitude, latest.latitude]}
    mode="chase"
  />
</Map>`,
      },
    ],
    fullCode: `"use client";

import { useEffect, useState } from "react";

import { Map } from "@/components/ui/map";
import {
  FlightChaseCamera,
  FlightTracker,
  type FlightChaseCameraMode,
} from "@/components/ui/flight";

const GLOBE = { type: "globe" } as const;

export function ChaseCameraReplay() {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [mode, setMode] = useState<FlightChaseCameraMode>("chase");
  const [locked, setLocked] = useState(true);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      // A full flight in about 70 seconds.
      setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + dt / 70)));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return (
    <div className="flex flex-col gap-3">
      <div className="h-[440px] overflow-hidden rounded-xl">
        <Map center={[121.2, 25]} zoom={4} pitch={60} projection={GLOBE}>
          <FlightTracker
            from="TPE"
            to="SFO"
            progress={progress}
            altitude={38000}
            speed={492}
          />
          <FlightChaseCamera
            from="TPE"
            to="SFO"
            progress={progress}
            mode={mode}
            onModeChange={setMode}
            locked={locked}
            onLockedChange={setLocked}
          />
        </Map>
      </div>
      <input
        type="range"
        aria-label="Flight progress"
        min={0}
        max={1000}
        value={Math.round(progress * 1000)}
        onChange={(event) => {
          setPlaying(false);
          setProgress(Number(event.target.value) / 1000);
        }}
      />
    </div>
  );
}`,
  },
  {
    slug: "night-lights-flight-map",
    title: "Light Up Cities on the Night Side of a React Flight Map",
    navTitle: "Night Lights Flight Map",
    description:
      "Turn on the world's city lights wherever the sun has set with NightLightsLayer, on top of the DayNightTerminator shade, and watch a night flight cross lit coastlines and dark oceans.",
    intro:
      "A night flight is a trip over the lights of cities. NightLightsLayer reads NASA's Black Marble imagery of the Earth at night — public tiles with no API key — and lights each pixel only where the sun is below the horizon at the moment you give it, fading the lights in through dusk. Stack it on DayNightTerminator and drive both from the flight's clock: cities switch on as the terminator sweeps west and switch off at dawn under the aircraft.",
    keywords: [
      "night lights map react",
      "city lights at night maplibre",
      "nasa black marble react",
      "day night map city lights",
      "night flight map",
    ],
    components: [
      { name: "NightLightsLayer", href: "/docs/flight#night-lights-layer" },
      { name: "DayNightTerminator", href: "/docs/flight#day-night-terminator" },
      { name: "FlightRoute", href: "/docs/flight#flight-route" },
    ],
    installItem: "@flightcn/flight",
    demo: NightLightsFlightDemo,
    demoNote:
      "Scrub the flight and watch the lights follow the night: cities light up at dusk and fade out at dawn. Lights: NASA Black Marble via GIBS. Schedules are illustrative.",
    steps: [
      {
        title: "Light up the night side",
        body: "Render DayNightTerminator first and NightLightsLayer after it, so the lights glow on top of the shade. A darker shade makes the lights stand out on a light basemap.\n\nOn its first render NightLightsLayer fetches the world at one tile zoom (64 tiles by default) and keeps only the pixels bright enough to be lights. Leave time out and it follows the current time, refreshing every minute, like the terminator.",
        code: `import { Map } from "@/components/ui/map";
import { DayNightTerminator, NightLightsLayer } from "@/components/ui/flight";

export function WorldAtNight() {
  return (
    <Map center={[60, 30]} zoom={1.4} renderWorldCopies>
      {/* No time prop: both follow the current time */}
      <DayNightTerminator opacity={0.6} showSun={false} />
      <NightLightsLayer />
    </Map>
  );
}`,
      },
      {
        title: "Fly through the night",
        body: "Give the terminator, the lights and the route's animation the same clock. All three use the same sun model, so the lights under the aircraft go out exactly where the route's sunrise marker sits.\n\nThe layer repaints at most once per animation frame, and only touches the lit pixels, so it keeps up with a scrubbed or playing timeline.",
        code: `const departure = new Date("2026-12-17T21:10:00Z").getTime();
const durationMinutes = 770;
const [progress, setProgress] = useState(0.3);
const time = departure + progress * durationMinutes * 60_000;

<Map center={[60, 35]} zoom={1.6} renderWorldCopies>
  <DayNightTerminator time={time} opacity={0.6} showSun={false} />
  <NightLightsLayer time={time} />
  <FlightRoute
    from="LHR"
    to="SIN"
    animate={{ progress }}
    sunEvents={{ departure, durationMinutes }}
  />
</Map>`,
      },
      {
        title: "Tune the lights or bring your own tiles",
        body: "color sets the tint of the lights and opacity their strength. threshold decides how bright a pixel of the imagery must be to count as a light rather than dark ground; raise it for fewer, brighter cities. detail is the tile zoom the imagery is read at, from 1 to 4: each step is twice as sharp and four times the tiles.\n\nThe default tiles are NASA's VIIRS Black Marble from GIBS, exported as NIGHT_LIGHTS_TILES; credit NASA when you show them. Any Web Mercator night-lights tiles work through tiles, as long as the server sends CORS headers, because the layer reads their pixels. twilight={false} switches the lights on at sunset instead of fading them in.",
        code: `<NightLightsLayer
  time={time}
  color="#a5f3fc"
  opacity={0.8}
  threshold={0.3}
  detail={4}
  onError={(error) => console.warn(error)}
/>`,
      },
    ],
    fullCode: `"use client";

import { useEffect, useState } from "react";

import { Map } from "@/components/ui/map";
import {
  DayNightTerminator,
  FlightRoute,
  NightLightsLayer,
} from "@/components/ui/flight";

const FLIGHT = {
  from: "LHR",
  to: "SIN",
  departure: "2026-12-17T21:10:00Z",
  durationMinutes: 770,
};

function formatElapsed(minutes: number) {
  const total = Math.round(minutes);
  return \`\${Math.floor(total / 60)}h \${String(total % 60).padStart(2, "0")}m\`;
}

export function NightLightsFlightMap() {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);

  const departure = new Date(FLIGHT.departure).getTime();
  const elapsed = progress * FLIGHT.durationMinutes;
  const time = departure + elapsed * 60_000;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + 0.004))),
      60,
    );
    return () => clearInterval(timer);
  }, [playing]);

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl">
      <Map center={[60, 35]} zoom={1.6} renderWorldCopies>
        <DayNightTerminator time={time} opacity={0.6} showSun={false} />
        <NightLightsLayer time={time} />
        <FlightRoute
          from={FLIGHT.from}
          to={FLIGHT.to}
          showAirports
          showLabel
          animate={{ progress }}
          sunEvents={{
            departure: FLIGHT.departure,
            durationMinutes: FLIGHT.durationMinutes,
          }}
        />
      </Map>
      <div className="absolute right-3 bottom-3 left-3 rounded-xl border bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur sm:right-auto sm:bottom-4 sm:left-4 sm:w-[360px]">
        <div className="flex justify-between font-mono text-xs">
          <span>{formatElapsed(elapsed)} after takeoff</span>
          <span>{new Date(time).toISOString().slice(11, 16)} UTC</span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((value) => !value)}
            className="rounded-md border px-2 py-0.5 text-xs"
          >
            {playing ? "Pause" : "Play"}
          </button>
          <input
            type="range"
            aria-label="Flight progress"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(event) => {
              setPlaying(false);
              setProgress(Number(event.target.value) / 1000);
            }}
            className="flex-1"
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Lights: NASA Black Marble via GIBS
        </p>
      </div>
    </div>
  );
}`,
  },
];

export function getRecipeBySlug(slug: string): RecipeConfig | undefined {
  return recipesConfig.find((recipe) => recipe.slug === slug);
}
