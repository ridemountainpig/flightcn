import type { ComponentType } from "react";

import { LiveFlightTrackerDemo } from "@/components/recipes/demos/live-flight-tracker-demo";
import { AirlineRouteMapDemo } from "@/components/recipes/demos/airline-route-map-demo";
import { FlightHistoryMapDemo } from "@/components/recipes/demos/flight-history-map-demo";
import { TimeZoneFlightDemo } from "@/components/recipes/demos/time-zone-flight-demo";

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
];

export function getRecipeBySlug(slug: string): RecipeConfig | undefined {
  return recipesConfig.find((recipe) => recipe.slug === slug);
}
