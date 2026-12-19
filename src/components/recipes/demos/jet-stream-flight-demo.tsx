"use client";

import { useMemo, useState } from "react";

import { useReducedMotion } from "framer-motion";

import { Map } from "@/components/ui/map";
import {
  FlightRoute,
  JetStreamLayer,
  type RouteWindComparison,
  type WindField,
  type WindFieldBounds,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

import { FitRoutes } from "./fit-routes";

type DemoRoute = {
  label: string;
  from: string;
  to: string;
  /** Wind area around the route; east passes 180 to cross the date line. */
  bounds: WindFieldBounds;
};

const ROUTES: readonly DemoRoute[] = [
  { label: "TPE ⇄ NRT", from: "TPE", to: "NRT", bounds: [95, 0, 175, 56] },
  { label: "TPE ⇄ SFO", from: "TPE", to: "SFO", bounds: [105, 5, 250, 65] },
];

/** Bottom padding clears the wind panel. */
const FIT_PADDING = { top: 64, bottom: 150, left: 48, right: 48 };

/** Same ramp as JetStreamLayer's default shading, for the legend. */
const LEGEND_GRADIENT =
  "linear-gradient(90deg, rgba(125,211,252,0) 0%, rgba(56,189,248,.5) 20%, #3b82f6 40%, #8b5cf6 60%, #d946ef 80%, #f43f5e 100%)";

function formatMinutes(minutes: number) {
  const total = Math.round(Math.abs(minutes));
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
}

function formatKnots(knots: number) {
  const rounded = Math.round(knots);
  return `${rounded >= 0 ? "+" : "−"}${Math.abs(rounded)} kt`;
}

function WindRow({
  from,
  to,
  knots,
  minutes,
}: {
  from: string;
  to: string;
  knots: number;
  minutes: number;
}) {
  const tail = knots >= 0;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-semibold text-slate-950">
        {from} → {to}
      </span>
      <span>
        <span className={tail ? "text-emerald-700" : "text-rose-700"}>
          {formatKnots(knots)} {tail ? "tailwind" : "headwind"}
        </span>{" "}
        · {formatMinutes(minutes)}
      </span>
    </div>
  );
}

export function JetStreamFlightDemo({
  className,
  mapClassName,
}: {
  className?: string;
  /** Extra classes for the map box, e.g. a shorter height in previews. */
  mapClassName?: string;
}) {
  const reducedMotion = useReducedMotion();
  const [routeIndex, setRouteIndex] = useState(0);
  const [field, setField] = useState<WindField | null>(null);
  const [winds, setWinds] = useState<{
    index: number;
    value: RouteWindComparison;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  const route = ROUTES[routeIndex];
  const routes = useMemo(() => [{ from: route.from, to: route.to }], [route]);
  const current = winds?.index === routeIndex ? winds.value : null;

  return (
    <div
      className={cn(
        "relative h-96 min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#ececeb] lg:h-[480px]",
        mapClassName,
        className,
      )}
    >
      <Map
        className="h-full w-full"
        center={[150, 32]}
        zoom={2}
        styles={mapStyles}
        renderWorldCopies
      >
        <FitRoutes routes={routes} padding={FIT_PADDING} maxZoom={4} />
        <JetStreamLayer
          key={`wind-${routeIndex}`}
          bounds={route.bounds}
          animate={!reducedMotion}
          onLoad={setField}
          onError={() => setFailed(true)}
        />
        <FlightRoute
          key={`route-${routeIndex}`}
          from={route.from}
          to={route.to}
          tripType="round-trip"
          showAirports
          showLabel
          width={2.5}
          opacity={0.95}
          color="#0f172a"
          windsAloft={{
            onWindsChange: (value) => setWinds({ index: routeIndex, value }),
          }}
        />
      </Map>

      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
        {ROUTES.map((item, index) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setRouteIndex(index);
              setField(null);
              setFailed(false);
            }}
            className={cn(
              "rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.08em] uppercase shadow-sm backdrop-blur transition-colors",
              index === routeIndex
                ? "border-slate-950 bg-slate-950 text-white"
                : "border-black/10 bg-white/95 text-slate-700 hover:bg-white",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="absolute right-3 bottom-3 left-3 rounded-xl border border-black/10 bg-white/95 px-3 py-2.5 font-mono text-[11px] text-slate-700 shadow-sm backdrop-blur sm:right-auto sm:bottom-4 sm:left-4 sm:w-[380px]">
        <div className="flex items-center justify-between gap-3 text-[10px] tracking-[0.08em] text-slate-500 uppercase">
          <span>250 hPa winds · GFS</span>
          <span>
            {field
              ? `${field.time.toISOString().slice(0, 13).replace("T", " ")}:00 UTC`
              : failed
                ? "unavailable"
                : "loading…"}
          </span>
        </div>
        {current ? (
          <div className="mt-1.5 space-y-0.5">
            <WindRow
              from={route.from}
              to={route.to}
              knots={current.outbound.meanAlongTrack}
              minutes={current.outbound.windMinutes}
            />
            <WindRow
              from={route.to}
              to={route.from}
              knots={current.inbound.meanAlongTrack}
              minutes={current.inbound.windMinutes}
            />
            <p className="pt-0.5 text-slate-950">
              Return takes{" "}
              <span className="font-semibold">
                {formatMinutes(current.differenceMinutes)}{" "}
                {current.differenceMinutes >= 0 ? "longer" : "shorter"}
              </span>{" "}
              <span className="hidden text-slate-500 sm:inline">
                (still air {formatMinutes(current.outbound.stillAirMinutes)})
              </span>
            </p>
          </div>
        ) : (
          <p className="mt-1.5 text-slate-500">
            {failed
              ? "Could not reach Open-Meteo."
              : "Fetching winds along the route…"}
          </p>
        )}
        <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500">
          <span>50</span>
          <span
            aria-hidden="true"
            className="h-1.5 flex-1 rounded-full"
            style={{ background: LEGEND_GRADIENT }}
          />
          <span>200 kt</span>
        </div>
      </div>
    </div>
  );
}
