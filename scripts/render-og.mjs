// Renders the Open Graph cards in public/og/ (and the README banner,
// public/flightcn-og.png) from a real MapLibre globe: CARTO Dark Matter,
// NASA Black Marble city lights and great-circle routes. next/og cannot
// draw WebGL, so the cards are rendered here and committed as PNGs.
//
//   pnpm og:build                         # every card
//   pnpm og:build recipes                 # one card
//
// Needs Playwright with Chromium (`npx playwright install chromium`) and
// network access to basemaps.cartocdn.com and gibs.earthdata.nasa.gov.

import { createServer } from "node:http";
import { readFile, mkdir, copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const maplibreDir = path.dirname(
  require.resolve("maplibre-gl/dist/maplibre-gl.js"),
);
const fontsDir = path.join(root, "src/lib/og/fonts");

/** Airports the cards use, [longitude, latitude]. */
const AIRPORTS = {
  TPE: [121.23, 25.08],
  SFO: [-122.38, 37.62],
  LHR: [-0.45, 51.47],
  SIN: [103.99, 1.36],
  JFK: [-73.78, 40.64],
  NRT: [140.39, 35.77],
  DXB: [55.36, 25.25],
  SYD: [151.18, -33.95],
  LAX: [-118.41, 33.94],
  HND: [139.78, 35.55],
  ICN: [126.45, 37.46],
  BKK: [100.75, 13.69],
  HKG: [113.92, 22.31],
  KIX: [135.24, 34.43],
  CDG: [2.55, 49.01],
  AMS: [4.76, 52.31],
  SEA: [-122.31, 47.45],
  DEL: [77.1, 28.56],
};

const CARDS = {
  home: {
    file: "home.png",
    brandSize: "lg",
    title: "Beautiful flight<br>visualizations for React.",
    command: "npx shadcn add @flightcn/flight",
    center: [128, 24],
    zoom: 1.78,
    routes: [
      ["TPE", "SFO"],
      ["TPE", "LHR"],
      ["SIN", "SYD"],
      ["HND", "LAX"],
      ["ICN", "JFK"],
      ["SIN", "DXB"],
    ],
    highlight: ["TPE", "SFO"],
  },
  recipes: {
    file: "recipes.png",
    kicker: "Recipes",
    title: "Real flight features,<br>step by step.",
    command: "npx shadcn add @flightcn/flight",
    center: [132, 28],
    zoom: 1.9,
    routes: [
      ["TPE", "NRT"],
      ["TPE", "SFO"],
      ["SIN", "SYD"],
      ["HKG", "LAX"],
    ],
    highlight: ["TPE", "NRT"],
  },
  blocks: {
    file: "blocks.png",
    kicker: "Blocks",
    title: "Flight dashboards,<br>one command each.",
    command: "npx shadcn add @flightcn/flight-ops-overview",
    center: [112, 22],
    zoom: 1.85,
    routes: [
      ["HKG", "LHR"],
      ["HKG", "SYD"],
      ["HKG", "JFK"],
      ["HKG", "DXB"],
      ["HKG", "NRT"],
      ["HKG", "SIN"],
      ["HKG", "SFO"],
    ],
    highlight: ["HKG", "LHR"],
  },
  playground: {
    file: "playground.png",
    kicker: "Playground",
    title: "Compose a flight map,<br>copy the code.",
    command: "npx shadcn add @flightcn/flight",
    center: [118, 30],
    zoom: 1.85,
    routes: [
      ["TPE", "DXB"],
      ["DXB", "CDG"],
      ["CDG", "JFK"],
      ["TPE", "SEA"],
    ],
    highlight: ["TPE", "DXB"],
  },
  passport: {
    file: "passport.png",
    kicker: "Flight passport",
    title: "Every flight you've<br>taken, on one map.",
    command: "flightcn.yencheng.dev/passport",
    center: [122, 26],
    zoom: 1.85,
    routes: [
      ["TPE", "HND"],
      ["TPE", "KIX"],
      ["TPE", "ICN"],
      ["TPE", "BKK"],
      ["TPE", "SIN"],
      ["TPE", "AMS"],
      ["TPE", "SFO"],
      ["TPE", "LAX"],
      ["TPE", "DEL"],
    ],
    highlight: ["TPE", "AMS"],
  },
};

const page = (card) => `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<link rel="stylesheet" href="/maplibre/maplibre-gl.css">
<script src="/maplibre/maplibre-gl.js"></script>
<style>
@font-face{font-family:Geist;font-weight:400;src:url(/fonts/geist-latin-400-normal.woff)}
@font-face{font-family:Geist;font-weight:500;src:url(/fonts/geist-latin-500-normal.woff)}
@font-face{font-family:Geist;font-weight:700;src:url(/fonts/geist-latin-700-normal.woff)}
@font-face{font-family:"Geist Mono";font-weight:500;src:url(/fonts/geist-mono-latin-500-normal.woff)}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;background:#05070b;color:#f4f6fa;font-family:Geist,sans-serif;-webkit-font-smoothing:antialiased;position:relative}
#map{position:absolute;left:470px;top:-50px;width:860px;height:760px}
.maplibregl-ctrl-attrib{display:none!important}
.fade{position:absolute;inset:0;background:linear-gradient(90deg,#05070b 36%,rgba(5,7,11,.6) 48%,rgba(5,7,11,0) 64%)}
.brand{position:absolute;left:72px;top:68px;display:flex;align-items:center;gap:14px;font-size:30px;font-weight:700;letter-spacing:-.05em}
.brand img{width:44px;height:44px;border-radius:11px;box-shadow:0 0 0 1.5px rgba(255,255,255,.22)}
.lg .brand{top:auto;bottom:250px;gap:22px;font-size:84px}
.lg .brand img{width:96px;height:96px;border-radius:22px;box-shadow:0 0 0 2px rgba(255,255,255,.22)}
.kicker{position:absolute;left:72px;top:236px;font-family:"Geist Mono";font-weight:500;font-size:18px;letter-spacing:.12em;text-transform:uppercase;color:#ffb547}
h1{position:absolute;left:72px;top:272px;width:620px;font-size:54px;line-height:1.02;letter-spacing:-.045em;font-weight:700}
.lg h1{top:auto;bottom:126px;font-size:40px;font-weight:500;color:#c4cad5;letter-spacing:-.03em;line-height:1.12}
.cmd{position:absolute;left:72px;bottom:62px;font-family:"Geist Mono";font-weight:500;font-size:20px;color:#8a93a3}
.cmd b{color:#ffb547;font-weight:500}
</style></head>
<body class="${card.brandSize ?? ""}">
<div id="map"></div><div class="fade"></div>
<div class="brand"><img src="/icon.svg" alt="">flightcn</div>
${card.kicker ? `<div class="kicker">${card.kicker}</div>` : ""}
<h1>${card.title}</h1>
<div class="cmd"><b>${card.command.startsWith("npx") ? "$ " : "↗ "}</b>${card.command}</div>
<script>
const card = ${JSON.stringify(card)};
const AIRPORTS = ${JSON.stringify(AIRPORTS)};
const R = Math.PI / 180;
function arc(a, b, n = 128) {
  const [l1, p1] = [a[0] * R, a[1] * R], [l2, p2] = [b[0] * R, b[1] * R];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    let lon = Math.atan2(y, x) / R;
    if (out.length) { const prev = out[out.length - 1][0]; while (lon - prev > 180) lon -= 360; while (lon - prev < -180) lon += 360; }
    out.push([lon, Math.atan2(z, Math.sqrt(x * x + y * y)) / R]);
  }
  return out;
}
const lines = (pairs) => ({ type: "FeatureCollection", features: pairs.map(([a, b]) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: arc(AIRPORTS[a], AIRPORTS[b]) } })) });
const codes = [...new Set(card.routes.flat())];
const dots = { type: "FeatureCollection", features: codes.map((c) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: AIRPORTS[c] } })) };
const map = new maplibregl.Map({ container: "map", style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json", center: card.center, zoom: card.zoom, interactive: false, attributionControl: false, fadeDuration: 0, preserveDrawingBuffer: true });
map.on("style.load", () => {
  map.setProjection({ type: "globe" });
  for (const l of map.getStyle().layers) {
    if (l.type === "symbol") map.setLayoutProperty(l.id, "visibility", "none");
    else if (l.type === "background") map.setPaintProperty(l.id, "background-color", "#1c2434");
    else if (l.type === "fill" && l.id.includes("water")) map.setPaintProperty(l.id, "fill-color", "#04060b");
    else if (l.id === "boundary_country_outline") map.setLayoutProperty(l.id, "visibility", "none");
    else if (l.id === "boundary_country_inner") map.setPaintProperty(l.id, "line-color", "#33405a");
  }
  // A thin blue-grey coastline keeps the land readable at thumbnail size.
  map.addLayer({ id: "coast", type: "line", source: "protomaps", "source-layer": "water", paint: { "line-color": "#4a5d7e", "line-width": 0.9, "line-opacity": 0.9 } }, "boundary_country_inner");
  map.setSky({ "sky-color": "#05070b", "horizon-color": "#2b4272", "fog-color": "#05070b", "atmosphere-blend": 0.9 });
  map.addSource("lights", { type: "raster", tiles: ["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png"], tileSize: 256, maxzoom: 8 });
  // The city light tiles are opaque, so they sit under the water and the
  // coastline; a raised black point lets the land read as land.
  map.addLayer({ id: "lights", type: "raster", source: "lights", paint: { "raster-opacity": 1, "raster-saturation": -0.2, "raster-contrast": 0.35, "raster-brightness-min": 0.11 } }, "water");
  map.addSource("routes", { type: "geojson", data: lines(card.routes) });
  map.addSource("highlight", { type: "geojson", data: lines([card.highlight]) });
  map.addLayer({ id: "glow", type: "line", source: "routes", layout: { "line-cap": "round" }, paint: { "line-color": "#ffad42", "line-width": 9, "line-blur": 7, "line-opacity": 0.35 } });
  map.addLayer({ id: "routes", type: "line", source: "routes", layout: { "line-cap": "round" }, paint: { "line-color": "#ffad42", "line-width": 1.8, "line-opacity": 0.85 } });
  map.addLayer({ id: "hl", type: "line", source: "highlight", layout: { "line-cap": "round" }, paint: { "line-color": "#ffd89a", "line-width": 3 } });
  map.addSource("dots", { type: "geojson", data: dots });
  map.addLayer({ id: "halo", type: "circle", source: "dots", paint: { "circle-radius": 9, "circle-color": "#ffad42", "circle-opacity": 0.28, "circle-blur": 0.4 } });
  map.addLayer({ id: "dots", type: "circle", source: "dots", paint: { "circle-radius": 3.6, "circle-color": "#ffe2b0", "circle-stroke-width": 2, "circle-stroke-color": "#05070b" } });
  map.on("error", (e) => {
    // Out-of-coverage tiles answer 404 and stay blank; anything else means
    // the city lights are missing and the card must not be written.
    if (e.sourceId === "lights" && e.error?.status !== 404) window.ogError = e.error?.message ?? "city lights tile failed";
  });
  map.once("idle", () => { window.ogReady = true; });
});
</script></body></html>`;

const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
  ".html": "text/html",
};

async function main() {
  const only = process.argv.slice(2);
  const names = only.length ? only : Object.keys(CARDS);
  const unknown = names.filter((n) => !CARDS[n]);
  if (unknown.length) throw new Error(`Unknown card: ${unknown.join(", ")}`);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    try {
      let body;
      if (url.pathname.startsWith("/card/"))
        body = page(CARDS[url.pathname.slice(6)]);
      else if (url.pathname.startsWith("/maplibre/"))
        body = await readFile(
          path.join(maplibreDir, path.basename(url.pathname)),
        );
      else if (url.pathname.startsWith("/fonts/"))
        body = await readFile(path.join(fontsDir, path.basename(url.pathname)));
      else if (url.pathname === "/icon.svg")
        body = await readFile(path.join(root, "public/flightcn-icon.svg"));
      else throw new Error("not found");
      res.writeHead(200, {
        "content-type": url.pathname.startsWith("/card/")
          ? "text/html"
          : (types[path.extname(url.pathname)] ?? "application/octet-stream"),
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  const browser = await chromium.launch({
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });
  const outDir = path.join(root, "public/og");
  await mkdir(outDir, { recursive: true });
  try {
    for (const name of names) {
      const tab = await browser.newPage({
        viewport: { width: 1200, height: 630 },
        // Drawn at 2x and scaled down, so lines and lights stay sharp.
        deviceScaleFactor: 2,
      });
      await tab.goto(`http://127.0.0.1:${port}/card/${name}`);
      await tab.waitForFunction(
        () => window.ogReady === true || window.ogError,
        null,
        { timeout: 90_000 },
      );
      await tab.waitForTimeout(300);
      const error = await tab.evaluate(() => window.ogError);
      if (error) throw new Error(`${name}: ${error}`);
      await tab.evaluate(() => document.fonts.ready);
      await tab.waitForTimeout(500);
      const out = path.join(outDir, CARDS[name].file);
      await tab.screenshot({ path: out, scale: "css" });
      await tab.close();
      console.log(`wrote public/og/${CARDS[name].file}`);
      if (name === "home") {
        await copyFile(out, path.join(root, "public/flightcn-og.png"));
        console.log("wrote public/flightcn-og.png");
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
