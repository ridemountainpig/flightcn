"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { useReducedMotion } from "framer-motion";
import { Play, Square } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import { ShikiCodeBlock } from "@/components/ui/shiki-code-block";
import { Map } from "@/components/ui/map";
import {
  AircraftTrail,
  FlightFlow,
  FlightAirport,
  FlightMultiRoute,
  FlightNetwork,
  FlightRange,
  FlightRoute,
  FlightRouteLabel,
  FlightRoutes,
  FlightTracker,
} from "@/registry/flight";
import { SatelliteOrbit, SatelliteOrbits } from "@/registry/satellite-orbit";
import {
  examplesByProduct,
  mapStyles,
  routeExamples,
  showcaseCopy,
  type ExampleConfig,
  type ExampleId,
} from "@/components/home/home-config";
import {
  ProductSwitcher,
  type ProductKey,
} from "@/components/product-switcher";
import { useResponsiveZoom } from "@/lib/map-responsive-zoom";
import { ChapterKicker } from "@/components/chapter-kicker";
import { WhenNear } from "@/components/home/when-near";

const CUSTOM_SATELLITE_SVG_PATHS = {
  asteroid: "/showcase/asteroid.svg",
  iss: "/showcase/international-space-station.svg",
} as const;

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

const TRAIL_ALTITUDE_COLOR_STOPS = [
  { altitude: 0, color: "#22c55e" },
  { altitude: 10000, color: "#06b6d4" },
  { altitude: 24000, color: "#2563eb" },
  { altitude: 39000, color: "#7c3aed" },
] as const;

const FLOW_ROUTES = [
  { from: "HND", to: "TPE", value: 14 },
  { from: "ICN", to: "TPE", value: 8 },
  { from: "HKG", to: "TPE", value: 11 },
  { from: "BKK", to: "TPE", value: 7 },
  { from: "MNL", to: "TPE", value: 6 },
] as const;

function CustomSatellitePairExample({ animated }: { animated: boolean }) {
  const [svgIcons, setSvgIcons] = useState<{
    asteroid?: string;
    iss?: string;
  }>({});

  useEffect(() => {
    let isCancelled = false;

    async function loadSvgIcons() {
      try {
        const [asteroid, iss] = await Promise.all([
          fetch(CUSTOM_SATELLITE_SVG_PATHS.asteroid).then((response) =>
            response.text(),
          ),
          fetch(CUSTOM_SATELLITE_SVG_PATHS.iss).then((response) =>
            response.text(),
          ),
        ]);

        if (!isCancelled) {
          setSvgIcons({ asteroid, iss });
        }
      } catch {
        if (!isCancelled) {
          setSvgIcons({});
        }
      }
    }

    void loadSvgIcons();

    return () => {
      isCancelled = true;
    };
  }, []);

  return (
    <>
      <SatelliteOrbit
        inclination={46}
        ascendingNode={10}
        name="ISS"
        showLabel
        labelPosition="right"
        animate={animated ? { duration: 8000 } : false}
        satelliteIconSvg={svgIcons.iss}
        satelliteIconRotationOffset={-90}
      />
      <SatelliteOrbit
        inclination={-18}
        ascendingNode={116}
        name="Asteroid"
        showLabel
        labelPosition="left"
        animate={animated ? { duration: 10000 } : false}
        satelliteIconSvg={svgIcons.asteroid}
      />
    </>
  );
}

function renderExample(exampleId: ExampleId, animated: boolean): ReactNode {
  switch (exampleId) {
    case "airport-dot":
      return (
        <>
          <FlightAirport code="TPE" showLabel />
          <FlightAirport code="HND" showLabel />
          <FlightAirport code="ICN" showLabel />
        </>
      );
    case "flight-route":
      return <FlightRoute from="JFK" to="LHR" showAirports showLabel />;
    case "route-hover":
      return (
        <FlightRoute
          from="TPE"
          to="HND"
          showAirports
          showLabel
          hoverEffect
          tripType="round-trip"
        />
      );
    case "flight-routes":
      return <FlightRoutes routes={routeExamples} showAirports showLabel />;
    case "multiple-leg":
      return (
        <FlightMultiRoute
          waypoints={["TPE", "DXB", "ZRH", "JFK"]}
          showAirports
          showLabel
        />
      );
    case "animation":
      return (
        <>
          <FlightRoute
            from="NRT"
            to="TPE"
            showAirports
            showLabel
            tripType="round-trip"
            animate={animated ? { duration: 5000 } : false}
          />
          <FlightRoute
            from="TPE"
            to="DXB"
            showAirports
            showLabel
            tripType="one-way"
            animate={animated ? { duration: 8000 } : false}
          />
        </>
      );
    case "globe":
      return <FlightRoute from="CDG" to="SYD" showAirports showLabel />;
    case "flight-tracker":
      return (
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
      );
    case "flight-route-label":
      return (
        <>
          <FlightRoute from="TPE" to="HND" showAirports />
          <FlightRouteLabel
            from="TPE"
            to="HND"
            mode="aircraft"
            position={0.08}
            size="md"
            labelPosition="right"
            animate={animated ? { duration: 7200 } : false}
          >
            BR 198 · 42 min
          </FlightRouteLabel>
        </>
      );
    case "flight-network":
      return <FlightNetwork routes={NETWORK_ROUTES} />;
    case "flight-range":
      return (
        <FlightRange
          origin="TPE"
          ranges={[
            { distance: 800, color: "#bfdbfe", opacity: 0.08 },
            { distance: 1800, color: "#60a5fa", opacity: 0.055 },
            { distance: 3200, color: "#2563eb", opacity: 0.035 },
          ]}
        />
      );
    case "aircraft-trail":
      return (
        <AircraftTrail
          positions={TRAIL_POSITIONS}
          altitudeColorStops={TRAIL_ALTITUDE_COLOR_STOPS}
          startOpacity={0.42}
        />
      );
    case "flight-flow":
      return (
        <FlightFlow
          routes={FLOW_ROUTES}
          aircraftCount={30}
          animate={animated}
        />
      );
    case "satellite-orbit":
      return (
        <SatelliteOrbit
          inclination={51.6}
          ascendingNode={-28}
          name="ISS"
          showLabel
          animate={animated ? { duration: 12000 } : false}
        />
      );
    case "satellite-orbits":
      return (
        <SatelliteOrbits
          orbits={[
            { inclination: 51.6, ascendingNode: -28, name: "ISS" },
            { inclination: 97.4, ascendingNode: 38, name: "NOAA-20" },
            { inclination: 53, ascendingNode: -120, name: "Starlink" },
          ]}
          showLabel
          animate={animated ? { duration: 12000 } : false}
        />
      );
    case "satellite-custom-icon":
      return <CustomSatellitePairExample animated={animated} />;
    default:
      return null;
  }
}

/** The selected example's story and code, beside the map. */
function ExampleCodePanel({
  selectedExample,
}: {
  selectedExample: ExampleConfig;
}) {
  return (
    <div className="code-surface flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-slate-950 text-slate-100 xl:h-full">
      <div className="border-b border-white/10 px-5 pt-5 pb-4">
        <p className="font-mono text-[10px] tracking-[0.15em] text-orange-300 uppercase">
          {selectedExample.eyebrow}
        </p>
        <h3 className="mt-2 text-lg font-medium tracking-[-0.02em] text-white">
          {selectedExample.title}
        </h3>
        <p className="mt-1.5 text-[13px] leading-6 text-slate-400">
          {selectedExample.description}
        </p>
      </div>
      <div className="flex items-center justify-between border-b border-white/10 pr-2 pl-5 font-mono text-[10px] tracking-[0.12em] text-slate-500">
        <span>EXAMPLE.TSX</span>
        <CopyButton
          key={selectedExample.code}
          text={selectedExample.code}
          label="Copy example code"
          className="hover:bg-white/10"
        />
      </div>
      <div className="custom-scrollbar min-h-0 max-w-full flex-1 overflow-auto px-5 py-4">
        <ShikiCodeBlock
          code={selectedExample.code}
          className="[&_pre]:text-[11px] sm:[&_pre]:text-xs"
        />
      </div>
    </div>
  );
}

function ExamplePreview({
  selectedExample,
}: {
  selectedExample: ExampleConfig;
}) {
  const zoom = useResponsiveZoom(selectedExample.zoom);
  const reducedMotion = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const hasAnimation = [
    "animation",
    "flight-route-label",
    "flight-flow",
    "satellite-orbit",
    "satellite-orbits",
    "satellite-custom-icon",
  ].includes(selectedExample.id);

  return (
    <div className="relative h-80 min-w-0 overflow-hidden rounded-xl bg-slate-100 sm:h-104 xl:h-full">
      <WhenNear className="h-full w-full">
        <Map
          className="h-full w-full"
          viewport={{
            center: selectedExample.center,
            zoom,
          }}
          onViewportChange={() => {}}
          styles={mapStyles}
          projection={selectedExample.projection}
        >
          {renderExample(selectedExample.id, !paused && !reducedMotion)}
        </Map>
      </WhenNear>
      {hasAnimation ? (
        <button
          type="button"
          onClick={() => setPaused((previous) => !previous)}
          disabled={!!reducedMotion}
          aria-pressed={paused}
          className="pressable absolute top-3 right-3 flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 shadow-sm hover:bg-slate-50"
        >
          {paused || reducedMotion ? <Play size={13} /> : <Square size={13} />}
          {reducedMotion
            ? "Reduced motion"
            : paused
              ? "Play animation"
              : "Stop animation"}
        </button>
      ) : null}
      {selectedExample.id === "route-hover" && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-10 max-w-[min(11.5rem,calc(100%-1rem))] rounded-2xl border border-white/10 bg-white/95 px-2.5 py-2 shadow-[0_8px_22px_rgba(15,23,42,0.1)] backdrop-blur sm:bottom-4 sm:left-4 sm:max-w-64 sm:rounded-3xl sm:px-5 sm:py-4 sm:shadow-[0_12px_30px_rgba(15,23,42,0.12)]">
          <p className="text-[11px] leading-snug font-semibold text-slate-950 sm:text-xs sm:leading-[1.6]">
            Taipei (TPE) ↔ Tokyo (HND)
          </p>
          <div className="my-2 h-px bg-slate-200 sm:my-3" />
          <div className="space-y-1.5 sm:space-y-2.5">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <span className="text-[10px] leading-tight text-slate-500 sm:text-xs sm:leading-[1.6]">
                Distance
              </span>
              <span className="text-[10px] leading-tight text-slate-950 sm:text-xs sm:leading-[1.6]">
                2,121 km
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <span className="text-[10px] leading-tight text-slate-500 sm:text-xs sm:leading-[1.6]">
                Est. Time
              </span>
              <span className="text-[10px] leading-tight text-slate-950 sm:text-xs sm:leading-[1.6]">
                ~2h 30m
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <span className="text-[10px] leading-tight text-slate-500 sm:text-xs sm:leading-[1.6]">
                Type
              </span>
              <span className="text-[10px] leading-tight text-slate-950 sm:text-xs sm:leading-[1.6]">
                Round Trip
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const EXAMPLE_GROUPS: readonly { name: string; ids: readonly ExampleId[] }[] = [
  {
    name: "Routes",
    ids: [
      "flight-route",
      "animation",
      "airport-dot",
      "flight-routes",
      "multiple-leg",
      "route-hover",
      "globe",
      "flight-route-label",
    ],
  },
  { name: "Tracking", ids: ["flight-tracker", "flight-flow"] },
  { name: "Networks", ids: ["flight-network", "flight-range"] },
  { name: "Trails", ids: ["aircraft-trail"] },
  {
    name: "Satellite",
    ids: ["satellite-orbit", "satellite-orbits", "satellite-custom-icon"],
  },
];

/** Category tabs, then one chip per example in the open category. */
function ExampleSelector({
  examples,
  selectedExample,
  onSelect,
}: {
  examples: readonly ExampleConfig[];
  selectedExample: ExampleConfig;
  onSelect: (exampleId: ExampleId) => void;
}) {
  const groups = EXAMPLE_GROUPS.map((group) => ({
    name: group.name,
    items: examples.filter((example) => group.ids.includes(example.id)),
  })).filter((group) => group.items.length > 0);
  const activeGroup =
    groups.find((group) =>
      group.items.some((example) => example.id === selectedExample.id),
    ) ?? groups[0];

  return (
    <div className="flex min-w-0 flex-col gap-3 px-1 pb-1 sm:flex-row sm:items-center sm:gap-4">
      {groups.length > 1 ? (
        <div
          role="group"
          aria-label="Example categories"
          className="flex shrink-0 gap-1 overflow-x-auto rounded-lg bg-slate-200/60 p-1"
        >
          {groups.map((group) => {
            const isActive = group.name === activeGroup.name;
            return (
              <button
                key={group.name}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelect(group.items[0].id)}
                className={`pressable rounded-md px-3 py-1.5 text-[13px] font-medium whitespace-nowrap ${
                  isActive
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                {group.name}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="custom-scrollbar -mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 py-0.5">
        {activeGroup.items.map((example) => {
          const isActive = example.id === selectedExample.id;
          return (
            <button
              key={example.id}
              type="button"
              onClick={() => onSelect(example.id)}
              aria-pressed={isActive}
              className={`pressable rounded-full border px-3 py-1.5 text-[13px] whitespace-nowrap ${
                isActive
                  ? "border-orange-300 bg-orange-50 text-orange-800"
                  : "border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-950"
              }`}
            >
              {example.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ShowcaseSection({
  product,
  onProductChange,
}: {
  product: ProductKey;
  onProductChange: (next: ProductKey) => void;
}) {
  const examples = useMemo(() => examplesByProduct[product], [product]);
  const [selectedProduct, setSelectedProduct] = useState(product);
  const [selectedExampleId, setSelectedExampleId] = useState<ExampleId>(
    examples[0].id,
  );

  if (selectedProduct !== product) {
    setSelectedProduct(product);
    setSelectedExampleId(examples[0].id);
  }

  const selectedExample =
    examples.find((example) => example.id === selectedExampleId) ?? examples[0];
  const copy = showcaseCopy[product];

  const handleSelectExample = (exampleId: ExampleId) => {
    setSelectedExampleId(exampleId);
  };

  return (
    <section id="showcase" className="scroll-mt-6 pt-20 sm:pt-28">
      <div className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <ChapterKicker index={1} total={3}>
            {copy.eyebrow}
          </ChapterKicker>
          <h2 className="section-title mt-4 max-w-2xl">{copy.title}</h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-7 text-slate-600">
            {copy.description}
          </p>
        </div>
        <ProductSwitcher value={product} onChange={onProductChange} />
      </div>

      <ExampleSelector
        examples={examples}
        selectedExample={selectedExample}
        onSelect={handleSelectExample}
      />
      <div className="mt-3 grid min-w-0 gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgb(14_20_32/0.04),0_24px_48px_-24px_rgb(14_20_32/0.18)] xl:h-148 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <ExamplePreview selectedExample={selectedExample} />
        <ExampleCodePanel selectedExample={selectedExample} />
      </div>
    </section>
  );
}
