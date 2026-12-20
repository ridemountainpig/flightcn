<p align="center">
  <img src="public/flightcn-og.png" alt="flightcn - flight visualization components for React" />
</p>

# flightcn

**Every flight, beautifully mapped.** Routes, live tracking, jet streams and 3D chase cameras: copy-paste React components for MapLibre and [mapcn](https://mapcn.dev), starting from two airport codes.

Install them with the shadcn CLI and own the code, from a single route to a complete airline network.

```bash
npx shadcn@latest add @flightcn/flight
```

[Documentation](https://flightcn.yencheng.dev/docs/flight) · [Playground](https://flightcn.yencheng.dev/playground) · [Blocks](https://flightcn.yencheng.dev/blocks) · [Recipes](https://flightcn.yencheng.dev/recipes) · [Flight Passport](https://flightcn.yencheng.dev/passport)

<p>
  <a href="https://github.com/ridemountainpig/flightcn/stargazers"><img src="https://shieldcn.dev/github/stars/ridemountainpig/flightcn.svg?variant=secondary" alt="GitHub stars" /></a>
  <a href="./LICENSE"><img src="https://shieldcn.dev/github/license/ridemountainpig/flightcn.svg?variant=secondary" alt="License: MIT" /></a>
</p>

## Quick start

```tsx
import { Map } from "@/components/ui/map";
import { FlightRoute } from "@/components/ui/flight";

export default function Demo() {
  return (
    <Map className="h-screen w-screen" center={[121.5, 25]} zoom={3}>
      <FlightRoute from="TPE" to="LAX" showAirports showLabel />
    </Map>
  );
}
```

Airports resolve from a built-in [OurAirports](https://ourairports.com/data/) registry, and routes are drawn as great circles that handle the antimeridian.

## Routes and live tracking

![A flight from Taipei to Los Angeles tracked on a night globe, with completed and remaining segments](public/demos/flight-tracking.gif)

- **Routes from IATA codes.** [`FlightRoute`](https://flightcn.yencheng.dev/docs/flight#flight-route), [`FlightRoutes`](https://flightcn.yencheng.dev/docs/flight#flight-routes) and [`FlightMultiRoute`](https://flightcn.yencheng.dev/docs/flight#flight-multi-route) cover one route, many routes and multi-leg journeys.
- **Controlled tracking.** [`FlightTracker`](https://flightcn.yencheng.dev/docs/flight#flight-tracker) splits the route into completed and remaining segments and turns the aircraft to its heading. Feed it from any flight data API.
- **Labels that follow the plane.** [`FlightRouteLabel`](https://flightcn.yencheng.dev/docs/flight#flight-route-label) places labels along the route or on the aircraft.
- **A 3D chase camera.** [`FlightChaseCamera`](https://flightcn.yencheng.dev/docs/flight#flight-chase-camera) follows the aircraft on the globe from behind the tail, in orbit or looking ahead, and hands control back when you drag.

## Networks and traffic

![A weighted global flight network on a night globe, focusing one hub at a time](public/demos/flight-network.gif)

- **Weighted networks.** [`FlightNetwork`](https://flightcn.yencheng.dev/docs/flight#flight-network) scales routes and airports by traffic and focuses the routes of the airport you select.
- **Traffic flow.** [`FlightFlow`](https://flightcn.yencheng.dev/docs/flight#flight-flow) animates aircraft along shared routes, or shows a static snapshot.
- **Range bands.** [`FlightRange`](https://flightcn.yencheng.dev/docs/flight#flight-range) draws true geodesic distance bands from an airport.

## What's around the flight

![Day and night, city lights and the detour around closed airspace on a Helsinki to Tokyo flight](public/demos/flight-context-layers.gif)

- **Day and night.** [`DayNightTerminator`](https://flightcn.yencheng.dev/docs/flight#day-night-terminator) shades the night side with twilight bands, [`NightLightsLayer`](https://flightcn.yencheng.dev/docs/flight#night-lights-layer) adds city lights, and routes can mark where a flight sees the sun rise or set.
- **Jet stream.** [`JetStreamLayer`](https://flightcn.yencheng.dev/docs/flight#jet-stream-layer) draws live 250 hPa winds and the tailwind or headwind on a route.
- **Closed airspace.** [`AirspaceAvoidanceLayer`](https://flightcn.yencheng.dev/docs/flight#airspace-avoidance-layer) compares the great circle with the detour, with the extra distance, time and fuel.
- **ETOPS.** [`EtopsLayer`](https://flightcn.yencheng.dev/docs/flight#etops-layer) draws diversion areas for twin-engine aircraft and flags the stretches beyond the limit.

ETOPS and airspace results use still air, simplified borders and a constant speed and fuel burn. Treat them as a visual approximation, not flight planning.

## Also included

- [`WindowViewGuide`](https://flightcn.yencheng.dev/docs/flight#window-view-guide): sunrise, sunset, landmarks and aurora per window side, with a recommended seat
- [`FlightTimeZoneStrip`](https://flightcn.yencheng.dev/docs/flight#flight-time-zones): local departure and arrival times, time zones, the date line and jet lag tips
- [`FlightAltitudeProfile`](https://flightcn.yencheng.dev/docs/flight#flight-altitude-profile): altitude and terrain under the map, linked to the aircraft
- [`AircraftTrail`](https://flightcn.yencheng.dev/docs/flight#aircraft-trail): recorded positions as a fading trail with altitude colors
- [Satellite orbits](https://flightcn.yencheng.dev/docs/satellite) on a globe, with ground tracks and custom markers: `npx shadcn@latest add @flightcn/satellite`
- [12 blocks](https://flightcn.yencheng.dev/blocks), full-page dashboards and pickers you install with one command, such as `npx shadcn@latest add @flightcn/flight-tracker-dashboard`
- [Recipes](https://flightcn.yencheng.dev/recipes) with a demo and full code, from a live flight tracker to a window seat guide
- A [playground](https://flightcn.yencheng.dev/playground) that composes layers and copies the React code, and a free [flight passport](https://flightcn.yencheng.dev/passport) for your own flight history

Type-compatible with both maplibre-gl v5 and v6.

## Development

```bash
pnpm install
pnpm dev             # run the site locally
pnpm lint
pnpm build
pnpm registry:build  # rebuild the shadcn registry
pnpm format
```

## Credits

Airport data from [OurAirports](https://ourairports.com/data/). Map land in share images from [Natural Earth](https://www.naturalearthdata.com/) (public domain) and flags from [Twemoji](https://github.com/jdecked/twemoji) (CC-BY 4.0). City lights from NASA's [Black Marble](https://blackmarble.gsfc.nasa.gov/) via GIBS, and winds and elevation from [Open-Meteo](https://open-meteo.com/).

## License

MIT License. See the [LICENSE](LICENSE) file for details.
