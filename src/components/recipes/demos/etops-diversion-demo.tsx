"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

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

/** Bottom padding clears the readout panel, top clears the controls. */
const FIT_PADDING = { top: 96, bottom: 150, left: 48, right: 48 };
const FIT_PADDING_COMPACT = { top: 76, bottom: 130, left: 20, right: 20 };

const COMPACT_QUERY = "(max-width: 639px)";

function subscribeCompact(onChange: () => void) {
  const query = window.matchMedia(COMPACT_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True below Tailwind's `sm` breakpoint. */
function useCompact() {
  return useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false,
  );
}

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
        "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-medium tracking-[0.06em] uppercase shadow-sm backdrop-blur transition-colors sm:px-2.5 sm:py-1 sm:text-[10px] sm:tracking-[0.08em]",
        active
          ? "border-slate-950 bg-slate-950 text-white"
          : "border-black/10 bg-white/95 text-slate-700 hover:bg-white",
      )}
    >
      {children}
    </button>
  );
}

export function EtopsDiversionDemo({
  className,
  mapClassName,
}: {
  className?: string;
  /** Extra classes for the map box, e.g. a shorter height in previews. */
  mapClassName?: string;
}) {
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
  const compact = useCompact();

  return (
    <div
      className={cn(
        "relative h-[420px] min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#ececeb] lg:h-[480px]",
        mapClassName,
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
        <FitRoutes
          routes={fitRoutes}
          padding={compact ? FIT_PADDING_COMPACT : FIT_PADDING}
          maxZoom={3}
        />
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

      <div className="absolute top-2 right-2 left-2 flex flex-col items-start gap-1.5 sm:top-3 sm:right-3 sm:left-3">
        <div className="scrollbar-none flex max-w-full gap-1 overflow-x-auto sm:flex-wrap sm:gap-1.5">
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
        <div
          role="group"
          aria-label="ETOPS level"
          className="flex items-center rounded-full border border-black/10 bg-white/95 p-0.5 font-mono text-[9px] font-medium uppercase shadow-sm backdrop-blur sm:text-[10px]"
        >
          <span className="pr-1 pl-2 tracking-[0.08em] text-slate-500">
            ETOPS
          </span>
          {ETOPS_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={level === etopsMinutes}
              onClick={() => setEtopsMinutes(level)}
              className={cn(
                "rounded-full px-2 py-0.5 transition-colors sm:px-2.5 sm:py-1",
                level === etopsMinutes
                  ? "bg-slate-950 text-white"
                  : "text-slate-700 hover:bg-slate-100",
              )}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      <div className="absolute right-2 bottom-2 left-2 rounded-xl border border-black/10 bg-white/95 px-2.5 py-2 shadow-sm backdrop-blur sm:right-auto sm:bottom-4 sm:left-4 sm:w-[380px] sm:px-3 sm:py-2.5">
        <div className="flex items-center justify-between gap-3 font-mono text-[10px] text-slate-700 sm:text-[11px]">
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
        <p className="mt-1 text-[11px] leading-snug text-slate-500 sm:truncate">
          {pinned?.nearest
            ? `${Math.round(pinned.distanceFromOriginKm).toLocaleString("en-US")} km from ${route.from}: nearest alternate ${pinned.nearest.name}, ${formatMinutes(pinned.diversionMinutes)} on one engine`
            : "Hover the route or drag the slider."}
        </p>
      </div>
    </div>
  );
}
