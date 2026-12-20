<h1 align="center">Beautiful flight visualizations for React.</h1>

<p align="center">
  Routes, live tracking, networks, trails and satellite orbits — built with MapLibre and mapcn.
</p>

<p align="center">
  <a href="https://github.com/ridemountainpig/flightcn/stargazers"><img src="https://shieldcn.dev/github/stars/ridemountainpig/flightcn.svg?variant=secondary" alt="GitHub stars" /></a>
  <a href="./LICENSE"><img src="https://shieldcn.dev/github/license/ridemountainpig/flightcn.svg?variant=secondary" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="https://flightcn.yencheng.dev/docs/flight"><img src="https://shieldcn.dev/badge/documentation.svg?variant=secondary" alt="Documentation" /></a>
  <a href="https://flightcn.yencheng.dev/playground"><img src="https://shieldcn.dev/badge/playground.svg?variant=secondary" alt="Playground" /></a>
  <a href="https://flightcn.yencheng.dev/satellite-playground"><img src="https://shieldcn.dev/badge/satellite_playground.svg?variant=secondary" alt="Satellite Playground" /></a>
  <a href="https://flightcn.yencheng.dev/blocks"><img src="https://shieldcn.dev/badge/blocks.svg?variant=secondary" alt="Blocks" /></a>
  <a href="https://flightcn.yencheng.dev/recipes"><img src="https://shieldcn.dev/badge/recipes.svg?variant=secondary" alt="Recipes" /></a>
  <a href="https://flightcn.yencheng.dev/passport"><img src="https://shieldcn.dev/badge/flight_passport.svg?variant=secondary" alt="Flight Passport" /></a>
  <a href="https://flightcn.yencheng.dev/#showcase"><img src="https://shieldcn.dev/badge/examples.svg?variant=secondary" alt="Examples" /></a>
</p>

```bash
npx shadcn@latest add @flightcn/flight
```

<p align="center">
  <img src="public/flightcn-og.png" alt="flightcn - flight visualization components for React" />
</p>

flightcn gives you flight visualization components you own. Start with two IATA codes, add airport labels, animate an aircraft, or build a complete route network.

## Highlights

- Built to work with `mapcn`
- Type-compatible with both maplibre-gl v5 and v6
- Render airports and routes directly from IATA codes like `TPE`, `HND`, and `LAX`
- Great-circle arc rendering with antimeridian handling
- Support for single routes, multiple routes, and multi-leg journeys
- Controlled live-flight tracking with completed and remaining route segments
- Weighted flight networks, geodesic range bands, and route annotations
- ETOPS diversion areas for twin-engine aircraft, with the stretches of a route beyond the limit
- Great circle vs. detour around closed airspace, with the extra distance, flying time and fuel
- Recorded aircraft trails with recent-position emphasis and animated traffic flow
- Day/night terminator with twilight bands, plus sunrise and sunset markers along a timed flight
- City lights on the night side from NASA's Black Marble imagery, fading in at dusk and out at dawn
- Live jet-stream winds (250 hPa) with outbound and return tailwind, headwind and time difference on a route
- Window seat guide: sunrise, sunset, landmarks and aurora per window side, with a recommended seat
- Local departure and arrival times, time zones and the date line along a route, and jet lag tips
- Altitude and terrain profile under the map, linked to the aircraft on the map, with top of climb and top of descent
- A 3D globe chase camera that follows an aircraft from behind the tail, in orbit or low and looking ahead, and hands control back when you drag
- Globe-based satellite orbit overlays with ground tracks and animated markers
- Custom satellite SVG marker support for orbital visualizations
- Optional airport labels, hover states, and route animation
- Built-in airport registry with `code`, `name`, `city`, `country`, `latitude`, and `longitude`
- 12 prebuilt blocks — dashboards, route pickers, traffic flows, and orbit trackers — installable with one shadcn command
- Interactive [playground](https://flightcn.yencheng.dev/playground) for composing visualizations and copying the generated React code
- Step-by-step [recipes](https://flightcn.yencheng.dev/recipes) — live flight tracker, airline route map, flight history map, day and night flight map, jet stream, window seat guide, ETOPS diversion map, airspace detours, flight time zones, a 3D chase camera and night lights, each with a demo and full code
- A free [flight passport](https://flightcn.yencheng.dev/passport) — paste your flights to get a lifetime map, travel stats, and a year in review you can share

## Install

### Flight

Add the flight components from the shadcn registry:

```bash
npx shadcn@latest add @flightcn/flight
```

The registry item depends on `mapcn`, so the required `map` component will also be pulled in through the registry dependency chain.

Installed files:

- `components/ui/flight.tsx`
- `components/ui/flight-airports.ts`
- `components/ui/flight-airports-utils.ts`
- `components/ui/flight-visualizations.tsx`
- `components/ui/flight-sun.ts`
- `components/ui/flight-wind.ts`
- `components/ui/flight-window-view.ts`
- `components/ui/flight-window-view-guide.tsx`
- `components/ui/flight-etops.ts`
- `components/ui/flight-airspace.ts`
- `components/ui/flight-chase-camera.tsx`
- `components/ui/flight-time-zones.ts`
- `components/ui/flight-time-zones-data.ts`
- `components/ui/flight-time-zone-strip.tsx`
- `components/ui/flight-altitude-profile.ts`
- `components/ui/flight-altitude-profile-strip.tsx`

### Satellite

Add the satellite overlay component from the shadcn registry:

```bash
npx shadcn@latest add @flightcn/satellite
```

Installed files:

- `components/ui/satellite-orbit.tsx`

## Quick Start

After installing from the shadcn registry, import the generated local `Map` and `FlightRoute` components, then render a route with airport markers:

```tsx
import { Map } from "@/components/ui/map";
import { FlightRoute } from "@/components/ui/flight";

export default function Demo() {
  return (
    <div className="h-screen w-screen">
      <Map className="h-full w-full" center={[121.5, 25]} zoom={3}>
        <FlightRoute from="TPE" to="LAX" showAirports showLabel />
      </Map>
    </div>
  );
}
```

## Components

### `FlightAirport`

Render a single airport marker from an IATA code or custom coordinates.

### `FlightRoute`

Render one route between two airports. Use this for the common point-to-point case.

### `FlightRoutes`

Render multiple independent routes in one map. Use this when each route should remain separate.

### `FlightMultiRoute`

Render a single journey across multiple waypoints. Use this when one trip should connect several legs in sequence.

### `FlightTracker`

Track one flight with controlled progress, split completed/remaining paths, aircraft heading, and operational details.

### `FlightRouteLabel`

Place fixed labels at a percentage along a great-circle route, or use `mode="aircraft"` to show a plane with a horizontal label that follows it along the route. Supports optional route-aligned rotation and `sm`, `md`, or `lg` sizing.

### `FlightNetwork`

![Weighted global flight network with connected-route focus rendered with flightcn](public/demos/flight-network.gif)

Render a weighted airport network with scalable routes and nodes plus connected-route focus interactions. Each route's optional `value` is a relative weight: higher values produce thicker routes and contribute more to the size of both connected airport nodes. It defaults to `1`.

### `FlightRange`

Draw one or more true geodesic distance bands from an airport or coordinate. Use a globe projection for long ranges when geographic shape matters; Mercator intentionally distorts high-latitude circles.

### `DayNightTerminator`

Shade the night side of the Earth for any moment, with civil, nautical and astronomical twilight bands and the subsolar point. Pair it with `FlightRoute`'s `sunEvents={{ departure, durationMinutes }}` to mark where a flight sees the sun rise or set, with the time after takeoff and which side of the aircraft to look out of. `getRouteSunEvents` returns the same data outside React.

### `JetStreamLayer`

Draw the jet-stream-level wind from Open-Meteo's public GFS forecast (no API key): speed shading from 50 to 200 kt plus streamlines that drift with the wind. Pass `bounds` as `[west, south, east, north]` to fetch only the area you show; Open-Meteo counts each grid point against its free quota. Give `FlightRoute` the `windsAloft` option to show the outbound and return tailwind or headwind and the estimated time difference in its tooltip. `compareRouteWinds` returns the same numbers outside React.

### `WindowViewGuide`

Tell passengers which window to look out of. Give it the airports and a departure time and it marks sunrise, sunset, landmarks passed in daylight (within 150 km by default) and dark high-latitude stretches where aurora may show, each tagged left or right from its bearing relative to the heading. A panel shows the timeline and recommends seat A or K. `WindowViewTimeline` renders the panel anywhere, and `getRouteWindowView` returns the same data outside React.

### `EtopsLayer`

Draw the ETOPS area of operation for twin-engine aircraft: a circle around each alternate airport sized by the approved one-engine flying time (`etopsMinutes` of 60, 120, 180 or 330, at `speedKnots`, default 420). Add `from` and `to` and the route turns red wherever the nearest alternate is beyond the limit; hovering it shows the nearest alternate and the diversion time. `analyzeEtopsRoute` returns the same analysis outside React. Distances are still-air great-circle distances, so treat it as a visual approximation, not flight planning.

### `AirspaceAvoidanceLayer`

Show why a flight can't fly the shortest route. Give it `from` and `to` and it draws the closed airspace as translucent polygons, the ideal great circle as a dashed line and the shortest route that stays out of every zone as a solid one, with the extra distance, flying time and fuel. Built-in sample zones cover Russia, Ukraine, Belarus, North Korea and Iran (simplified Natural Earth borders); pass `zones` your own GeoJSON Polygons, MultiPolygons, Features or FeatureCollections. A zone that contains the origin or destination can't be avoided, so it is left out of the detour and the map and reported in `ignoredZones`. `marginKm` (default 25) moves each corner of the detour that far outward from its border vertex; the legs between corners only avoid crossing it. Time and fuel use `cruiseSpeedKnots` (default 480) and `fuelBurnKgPerHour` (default 6000) in still air. `analyzeAirspaceAvoidance` returns the same analysis outside React. Treat it as a visual approximation, not flight planning.

### `FlightTimeZoneStrip`

Answer the passenger's clock questions for one flight: local departure and arrival times with UTC offsets, the time difference and calendar day change, every time zone boundary and the International Date Line along the great circle, the stretch that is night at the destination, and simple jet lag tips. A departure string without an offset is read as local time at the origin, every built-in airport has an IANA time zone, and offsets come from the browser's Intl data, so daylight saving time is handled. `FlightTimeZoneCrossings` marks the same boundaries and the date line on the map, and `getFlightTimeline` returns the data outside React.

### `FlightAltitudeProfile`

Add the side view under the map: the aircraft's altitude from takeoff to landing, the ground along the great circle and the top of climb (TOC) and top of descent (TOD). Hover, drag or use the arrow keys on it to read altitude, height above the ground and the distance to TOD; `onProgressChange` drives FlightRoute's `animate={{ progress }}` so the aircraft on the map follows, and `FlightAltitudeProfileMarkers` marks TOC, TOD and the aircraft's altitude on the map. Terrain comes from Open-Meteo's free elevation API by default, or pass your own elevations in meters; pass `altitudes` in feet to draw a recorded track instead of the modelled climb, cruise and 3° descent. `getFlightAltitudeProfile` returns the data outside React. The model is an illustration, not a flight plan.

### `FlightChaseCamera`

Make a replay feel like a film: a controller you drop inside a globe `<Map>` that keeps the camera on the aircraft. Pass the same `from`, `to` and `progress` you give `FlightTracker` or `FlightRoute`'s animation, or a live `position` (and `heading`), and pick a `mode`: `"chase"` behind the tail, `"orbit"` circling the aircraft, or `"forward"` low and looking out to the horizon. Moves are eased with the heading so playback stays smooth. Dragging, rotating or tilting the map hands the camera back to the user, wheel zoom adjusts the shot, and the built-in Re-lock button (or the `locked` prop) takes it again. It draws nothing itself.

### `AircraftTrail`

![Recorded aircraft trail replay with altitude gradient rendered with flightcn](public/demos/aircraft-trail.gif)

Draw ordered recorded positions as a fading actual flight path with a current-aircraft marker, optional smooth `altitudeColorStops`, and a dashed continuation to a destination or explicit planned waypoints. Automatic destination routes support adjustable `plannedCurvature`.

### `FlightFlow`

Show multiple aircraft sharing weighted routes as either a live animated traffic flow or a static traffic snapshot. Route `value` controls relative aircraft density, while an optional per-route `aircraftCount` sets an exact count.

### `SatelliteOrbit`

Render a single globe-based orbital path with an animated satellite marker, ground track, and optional custom SVG icon.

### `SatelliteOrbits`

Render multiple orbital overlays from one dataset while sharing animation, connector, and label behavior.

## Blocks

Prebuilt, full-page examples composed from flightcn components. Browse them at [flightcn.yencheng.dev/blocks](https://flightcn.yencheng.dev/blocks), then install any block with the shadcn CLI:

```bash
npx shadcn@latest add @flightcn/flight-tracker-dashboard
```

| Block                       | Description                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `flight-route-picker`       | Search airports, explore featured routes, and arrange multi-stop journeys with distance and time estimates |
| `flight-tracker-dashboard`  | Live flight progress beside an operations card with altitude, speed, and a playback scrubber               |
| `airline-network-dashboard` | Weighted hub-and-spoke network with a ranked destination sidebar and two-way highlighting                  |
| `airport-search-map`        | Searchable panel over the built-in airport database with fly-to markers                                    |
| `aircraft-trail-replay`     | Recorded track replay with an altitude-graded trail and dashed planned continuation                        |
| `flight-ops-overview`       | Operations dashboard with live KPI cards, a multi-flight map, and an en-route sidebar                      |
| `live-traffic-flow`         | Animated aircraft flowing along weighted global corridors with density presets                             |
| `departures-board`          | Status-filterable departure list that draws the selected flight on the map                                 |
| `aircraft-range-explorer`   | Compare aircraft reach from a departure airport with labeled range boundaries                              |
| `network-coverage-grid`     | Region-filtered coverage map with two-way selection between stat cards and markers                         |
| `flight-passport`           | Personal flight history from a pasted log, with lifetime stats and a month-by-month year in review         |
| `satellite-orbit-tracker`   | Multi-satellite constellation on a globe with visibility toggles and orbital metadata                      |

## Recipes

Step-by-step guides for the things people actually build with flightcn — each ships a live demo, the data format, and the full component to copy:

- [How to build a live flight tracker in React](https://flightcn.yencheng.dev/recipes/live-flight-tracker) — a controlled `FlightTracker` fed by any flight data API, with an OpenSky adapter example
- [How to build an airline route map in React](https://flightcn.yencheng.dev/recipes/airline-route-map) — a weighted hub-and-spoke network with `FlightNetwork` and click-to-inspect selection
- [How to visualize your flight history in React](https://flightcn.yencheng.dev/recipes/flight-history-map) — draw a year of flights with `FlightRoutes` and compute flights, airports, countries, and distance from the same log
- [How to show day, night and in-flight sunrise on a flight map](https://flightcn.yencheng.dev/recipes/day-night-flight-map) — shade the night side with `DayNightTerminator` and mark where a red-eye sees the sun rise or set with `FlightRoute`'s `sunEvents`
- [How to show the jet stream and tailwinds on a flight map](https://flightcn.yencheng.dev/recipes/jet-stream-flight-map) — live 250 hPa winds with `JetStreamLayer`, plus outbound and return tailwind or headwind and the time difference from `windsAloft`
- [How to build a window seat guide](https://flightcn.yencheng.dev/recipes/window-seat-guide) — `WindowViewGuide` marks sunrise, sunset, landmarks and aurora per window side and recommends seat A or K
- [How to draw ETOPS diversion areas](https://flightcn.yencheng.dev/recipes/etops-diversion-map) — `EtopsLayer` draws ETOPS 60 to 330-minute circles around alternates and flags the stretches of a route beyond the limit
- [How to compare the great circle with the detour around closed airspace](https://flightcn.yencheng.dev/recipes/airspace-avoidance-map) — `AirspaceAvoidanceLayer` draws the great circle, the detour around closed airspace such as Russia and Ukraine, and the extra distance, time and fuel
- [How to follow a flight with a 3D chase camera](https://flightcn.yencheng.dev/recipes/flight-chase-camera) — `FlightChaseCamera` follows the aircraft on the globe from behind the tail, in orbit or looking ahead, and hands control back when you drag
- [How to show local arrival time and jet lag tips](https://flightcn.yencheng.dev/recipes/flight-time-zones) — `FlightTimeZoneStrip` shows local departure and arrival times, time zones and the date line along the route, and jet lag tips
- [How to show a flight's altitude profile and the terrain below](https://flightcn.yencheng.dev/recipes/flight-altitude-profile) — `FlightAltitudeProfile` draws climb, cruise and descent over the ground, linked to the aircraft on the map

## Playground

Compose visualizations live at [flightcn.yencheng.dev/playground](https://flightcn.yencheng.dev/playground) — stack routes, trackers, networks, and trails on one map, tune every prop, and copy the generated React code. Share any composition with a copyable view-only link, or tune orbits in the [satellite playground](https://flightcn.yencheng.dev/satellite-playground).

## Airport Data

The built-in dataset is sourced from [OurAirports](https://ourairports.com/data/) and bundled locally in this project.

Current `AirportInfo` fields:

- `code`
- `name`
- `city`
- `country`
- `latitude`
- `longitude`

The flight passport page also loads a larger OurAirports list on demand (`src/data/airports-extended.json`, built by `scripts/build-airports-extended.mjs`). Its share images draw land from [Natural Earth](https://www.naturalearthdata.com/) (public domain) and flags from [Twemoji](https://github.com/jdecked/twemoji) (CC-BY 4.0).

## Docs

- Flight docs: [flightcn.yencheng.dev/docs/flight](https://flightcn.yencheng.dev/docs/flight)
- Satellite docs: [flightcn.yencheng.dev/docs/satellite](https://flightcn.yencheng.dev/docs/satellite)
- Flight install guide: [flightcn.yencheng.dev/docs/install/flight](https://flightcn.yencheng.dev/docs/install/flight)
- Satellite install guide: [flightcn.yencheng.dev/docs/install/satellite](https://flightcn.yencheng.dev/docs/install/satellite)
- Blocks: [flightcn.yencheng.dev/blocks](https://flightcn.yencheng.dev/blocks)
- Playground: [flightcn.yencheng.dev/playground](https://flightcn.yencheng.dev/playground)
- Flight passport: [flightcn.yencheng.dev/passport](https://flightcn.yencheng.dev/passport)
- Satellite playground: [flightcn.yencheng.dev/satellite-playground](https://flightcn.yencheng.dev/satellite-playground)
- Registry homepage: [flightcn.yencheng.dev](https://flightcn.yencheng.dev)

## Local Development

For local development:

```bash
pnpm install
pnpm dev
```

Useful commands:

```bash
pnpm lint
pnpm build
pnpm registry:build
pnpm format
```

## License

MIT License - see the [LICENSE](LICENSE) file for details.
