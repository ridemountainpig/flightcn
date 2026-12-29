"use client";

import Link from "next/link";

import { CopyButton } from "@/components/ui/copy-button";

import { flightInstallItem, satelliteInstallItem } from "./home-config";
import { LAYERS, NETWORK, type LayerId, type Layers } from "./scenes";

/** A complete file with the layers that are switched on. */
function buildSource(layers: Layers) {
  const used = LAYERS.filter((layer) => layers[layer.id]);
  const flight = used.filter((layer) => layer.id !== "orbit");
  // The satellite component is an item of its own in the registry.
  const items = [flightInstallItem];
  if (layers.orbit) items.push(satelliteInstallItem);
  const lines = [
    `// npx shadcn@latest add ${items.join(" ")}`,
    `import { Map } from "@/components/ui/map";`,
  ];
  if (flight.length > 0) {
    lines.push(
      `import {\n${flight.map((layer) => `  ${layer.tag},\n`).join("")}} from "@/components/ui/flight";`,
    );
  }
  if (layers.orbit) {
    lines.push(
      `import { SatelliteOrbit } from "@/components/ui/satellite-orbit";`,
    );
  }
  if (layers.routes) {
    lines.push(
      `\nconst routes = [\n${NETWORK.slice(0, 4)
        .map(({ from, to }) => `  { from: "${from}", to: "${to}" },\n`)
        .join("")}];`,
    );
  }
  lines.push(`
export function FlightMap() {
  return (
    <div className="h-screen w-full">
      <Map projection={{ type: "globe" }} center={[150, 28]} zoom={1.8}>
${used.map((layer) => `        ${layer.source}\n`).join("")}      </Map>
    </div>
  );
}`);
  return lines.join("\n");
}

/** The example is the control panel: each layer's line is its switch. */
export function CodePanel({
  layers,
  onToggle,
}: {
  layers: Layers;
  onToggle: (id: LayerId) => void;
}) {
  const source = buildSource(layers);
  return (
    <div className="home-code">
      <div className="home-code-lines">
        <p>
          {"<"}
          <b>Map</b> projection=<i>{'{{ type: "globe" }}'}</i>
          {">"}
        </p>
        {LAYERS.map((layer) => (
          <button
            key={layer.id}
            type="button"
            role="switch"
            aria-checked={layers[layer.id]}
            aria-label={`${layer.name} layer`}
            onClick={() => onToggle(layer.id)}
          >
            <span className="home-code-line">
              {"<"}
              <b>{layer.tag}</b>
              {layer.brief ? (
                <span className="home-code-brief"> {layer.brief}</span>
              ) : null}
              {" />"}
            </span>
            <span className="home-knob" aria-hidden="true" />
          </button>
        ))}
        <p>
          {"</"}
          <b>Map</b>
          {">"}
        </p>
      </div>
      <div className="home-code-foot">
        <span className="home-copy-code">
          Copy code
          <CopyButton
            key={source}
            text={source}
            label="Copy code"
            failure="Copy failed. Try again, or build it from the component docs."
          />
        </span>
        <Link href="/docs/flight">All components and props</Link>
      </div>
    </div>
  );
}
