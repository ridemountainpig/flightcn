/**
 * Prototype check for the jet-stream layer: fetch the 250 hPa wind along a
 * few routes from Open-Meteo and print the tailwind / headwind and the
 * estimated outbound vs return cruise times.
 *
 *   node scripts/check-jet-stream.mts            # live Open-Meteo data
 *   node scripts/check-jet-stream.mts --offline  # math check with a fixed wind
 */
import { airports } from "../src/registry/flight-airports.ts";
import {
  compareRouteWinds,
  type RouteWindComparison,
} from "../src/registry/flight-wind.ts";

const ROUTES: [string, string][] = [
  ["TPE", "NRT"],
  ["TPE", "SFO"],
];

const offline = process.argv.includes("--offline");

/** A fake fetch that answers every point with a uniform 100 kt westerly. */
const uniformWesterly: typeof fetch = async (input) => {
  const url = new URL(String(input));
  const count = url.searchParams.get("latitude")!.split(",").length;
  const now = Math.floor(Date.now() / 3_600_000) * 3600;
  const location = {
    hourly: {
      time: [now],
      wind_speed_250hPa: [100],
      wind_direction_250hPa: [270],
    },
  };
  return new Response(
    JSON.stringify(Array.from({ length: count }, () => location)),
  );
};

function coords(code: string): [number, number] {
  const airport = airports[code];
  return [airport.longitude, airport.latitude];
}

function report(from: string, to: string, result: RouteWindComparison) {
  const { outbound, inbound } = result;
  const fmt = (n: number) => (n >= 0 ? "+" : "") + n.toFixed(0);
  console.log(
    `\n${from} ⇄ ${to}  ${outbound.distanceNm.toFixed(0)} nm, TAS ${outbound.cruiseTas} kt`,
  );
  console.log(
    "  sample  lng,lat              hdg   wind(from/kt)  along  cross",
  );
  for (const s of outbound.samples) {
    console.log(
      `  ${s.progress.toFixed(2)}    ${s.coordinates[0].toFixed(1).padStart(7)},${s.coordinates[1].toFixed(1).padStart(5)}   ` +
        `${s.heading.toFixed(0).padStart(3)}°  ${s.direction.toFixed(0).padStart(3)}°/${s.speed.toFixed(0).padStart(3)}     ` +
        `${fmt(s.alongTrack).padStart(5)}  ${fmt(s.crossTrack).padStart(5)}`,
    );
  }
  console.log(
    `  ${from}→${to}: mean along-track ${fmt(outbound.meanAlongTrack)} kt, ` +
      `${outbound.windMinutes.toFixed(0)} min (still air ${outbound.stillAirMinutes.toFixed(0)})`,
  );
  console.log(
    `  ${to}→${from}: mean along-track ${fmt(inbound.meanAlongTrack)} kt, ` +
      `${inbound.windMinutes.toFixed(0)} min`,
  );
  console.log(`  return is ${fmt(result.differenceMinutes)} min vs outbound`);
}

const time = new Date();
console.log(
  offline
    ? "Offline: uniform 100 kt wind from 270°"
    : `Open-Meteo GFS 250 hPa, ${time.toISOString()}`,
);
for (const [from, to] of ROUTES) {
  const result = await compareRouteWinds(coords(from), coords(to), {
    time,
    fetcher: offline ? uniformWesterly : undefined,
  });
  report(from, to, result);
}
