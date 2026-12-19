"use client";

import { useMemo, useState } from "react";

import { Map } from "@/components/ui/map";
import {
  ETOPS_LEVELS,
  EtopsLayer,
  FlightAirport,
  getEtopsSampleAt,
  type EtopsRouteAnalysis,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

import { FitRoutes } from "./fit-routes";

const ROUTES = [
  { label: "TPE → SFO", from: "TPE", to: "SFO" },
  { label: "TPE → LHR", from: "TPE", to: "LHR" },
  { label: "SYD → SCL", from: "SYD", to: "SCL" },
  { label: "JNB → PER", from: "JNB", to: "PER" },
] as const;

/** Bottom padding clears the readout panel, top clears the chips. */
const FIT_PADDING = { top: 96, bottom: 150, left: 48, right: 48 };

function formatMinutes(minutes: number) {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  return hours > 0
    ? `${hours}h ${String(total % 60).padStart(2, "0")}m`
    : `${total} min`;
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.08em] uppercase shadow-sm backdrop-blur transition-colors",
        active
          ? "border-slate-950 bg-slate-950 text-white"
          : "border-black/10 bg-white/95 text-slate-700 hover:bg-white",
      )}
    >
      {children}
    </button>
  );
}

export function EtopsDiversionDemo({ className }: { className?: string }) {
  const [routeIndex, setRouteIndex] = useState(0);
  const [etopsMinutes, setEtopsMinutes] = useState(120);
  const [progress, setProgress] = useState(0.5);
  const [analysis, setAnalysis] = useState<EtopsRouteAnalysis | null>(null);

  const route = ROUTES[routeIndex];
  const fitRoutes = useMemo(
    () => [{ from: route.from, to: route.to }],
    [route],
  );
  const pinned = analysis ? getEtopsSampleAt(analysis, progress) : null;

  return (
    <div
      className={cn(
        "relative h-80 min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#ececeb] sm:h-96 lg:h-[480px]",
        className,
      )}
    >
      <Map
        className="h-full w-full"
        center={[180, 35]}
        zoom={1.5}
        styles={mapStyles}
        renderWorldCopies
      >
        <FitRoutes routes={fitRoutes} padding={FIT_PADDING} maxZoom={3} />
        <EtopsLayer
          from={route.from}
          to={route.to}
          etopsMinutes={etopsMinutes}
          circles="route"
          progress={progress}
          onAnalysisChange={setAnalysis}
        />
        <FlightAirport code={route.from} />
        <FlightAirport code={route.to} />
      </Map>

      <div className="absolute top-3 right-3 left-3 flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          {ROUTES.map((item, index) => (
            <Chip
              key={item.label}
              active={index === routeIndex}
              onClick={() => setRouteIndex(index)}
            >
              {item.label}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ETOPS_LEVELS.map((level) => (
            <Chip
              key={level}
              active={level === etopsMinutes}
              onClick={() => setEtopsMinutes(level)}
            >
              ETOPS {level}
            </Chip>
          ))}
        </div>
      </div>

      <div className="absolute right-3 bottom-3 left-3 rounded-xl border border-black/10 bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur sm:right-auto sm:bottom-4 sm:left-4 sm:w-[380px]">
        <div className="flex items-center justify-between gap-3 font-mono text-[11px] text-slate-700">
          <span>
            {analysis?.compliant ? (
              <span className="font-semibold text-slate-950">
                Within ETOPS {etopsMinutes} all the way
              </span>
            ) : analysis ? (
              <span className="font-semibold text-red-600">
                {Math.round(analysis.outsideShare * 100)}% beyond {etopsMinutes}{" "}
                min
              </span>
            ) : (
              "…"
            )}
          </span>
          {analysis?.worst?.nearest ? (
            <span>
              worst {formatMinutes(analysis.worst.diversionMinutes)} to{" "}
              {analysis.worst.nearest.name}
            </span>
          ) : null}
        </div>
        <input
          type="range"
          aria-label="Point along the route"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(event) => setProgress(Number(event.target.value) / 1000)}
          className="mt-2 w-full accent-slate-950"
        />
        <p className="mt-1 truncate text-[11px] text-slate-500">
          {pinned?.nearest
            ? `${Math.round(pinned.distanceFromOriginKm).toLocaleString("en-US")} km from ${route.from}: nearest alternate ${pinned.nearest.name}, ${formatMinutes(pinned.diversionMinutes)} on one engine`
            : "Hover the route or drag the slider."}
        </p>
      </div>
    </div>
  );
}
