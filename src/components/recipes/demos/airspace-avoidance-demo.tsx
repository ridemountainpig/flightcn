"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { Map, useMap } from "@/components/ui/map";
import {
  AIRSPACE_ZONES,
  AirspaceAvoidanceLayer,
  FlightAirport,
  formatAirspaceMinutes,
  type AirspaceAvoidanceAnalysis,
  type AirspaceZoneId,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

type DemoRoute = {
  label: string;
  from: string;
  to: string;
  /** Globe camera that keeps both the great circle and the detour in view */
  center: [number, number];
  zoom: number;
  /** Zoom below Tailwind's `sm` breakpoint */
  compactZoom: number;
};

const ROUTES: readonly DemoRoute[] = [
  {
    label: "TPE → LHR",
    from: "TPE",
    to: "LHR",
    center: [62, 44],
    zoom: 1.55,
    compactZoom: 1,
  },
  {
    label: "HND → LHR",
    from: "HND",
    to: "LHR",
    center: [72, 50],
    zoom: 1.45,
    compactZoom: 1,
  },
  {
    label: "HEL → NRT",
    from: "HEL",
    to: "NRT",
    center: [120, 62],
    zoom: 1.05,
    compactZoom: 0.4,
  },
  {
    label: "ICN → FRA",
    from: "ICN",
    to: "FRA",
    center: [68, 46],
    zoom: 1.5,
    compactZoom: 1,
  },
];

const ZONE_IDS: readonly AirspaceZoneId[] = [
  "russia",
  "ukraine",
  "belarus",
  "north-korea",
  "iran",
];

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

/** Points the globe at the selected route; smaller screens zoom out a step. */
function RouteCamera({
  center,
  zoom,
}: {
  center: [number, number];
  zoom: number;
}) {
  const { map, isLoaded } = useMap();
  const [longitude, latitude] = center;
  useEffect(() => {
    if (!map || !isLoaded) return;
    map.easeTo({ center: [longitude, latitude], zoom, duration: 600 });
  }, [isLoaded, latitude, longitude, map, zoom]);
  return null;
}

function Chip({
  active,
  onClick,
  children,
  tone = "dark",
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: "dark" | "red";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-medium tracking-[0.06em] uppercase shadow-sm backdrop-blur transition-colors sm:px-2.5 sm:py-1 sm:text-[10px] sm:tracking-[0.08em]",
        active
          ? tone === "red"
            ? "border-red-600 bg-red-600 text-white"
            : "border-slate-950 bg-slate-950 text-white"
          : "border-black/10 bg-white/95 text-slate-700 hover:bg-white",
      )}
    >
      {children}
    </button>
  );
}

function formatKm(km: number) {
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

export function AirspaceAvoidanceDemo({ className }: { className?: string }) {
  const [routeIndex, setRouteIndex] = useState(0);
  const [closed, setClosed] = useState<readonly AirspaceZoneId[]>([
    "russia",
    "ukraine",
    "belarus",
  ]);
  const [analysis, setAnalysis] = useState<AirspaceAvoidanceAnalysis | null>(
    null,
  );
  const compact = useCompact();

  const route = ROUTES[routeIndex];
  const zones = useMemo(
    () => ZONE_IDS.filter((zoneId) => closed.includes(zoneId)),
    [closed],
  );
  const toggleZone = (zoneId: AirspaceZoneId) =>
    setClosed((current) =>
      current.includes(zoneId)
        ? current.filter((item) => item !== zoneId)
        : [...current, zoneId],
    );

  const detoured = analysis ? analysis.waypoints.length > 2 : false;

  return (
    <div
      className={cn(
        "relative h-[440px] min-w-0 overflow-hidden rounded-xl border border-black/8 bg-slate-100 lg:h-[480px]",
        className,
      )}
    >
      <Map
        className="h-full w-full"
        scrollZoom={false}
        projection={{ type: "globe" }}
        center={route.center}
        zoom={route.zoom}
        styles={mapStyles}
      >
        <RouteCamera
          center={route.center}
          zoom={compact ? route.compactZoom : route.zoom}
        />
        <AirspaceAvoidanceLayer
          from={route.from}
          to={route.to}
          zones={zones}
          showSummary={!compact}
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
          aria-label="Closed airspace"
          className="scrollbar-none flex max-w-full items-center gap-1 overflow-x-auto sm:flex-wrap sm:gap-1.5"
        >
          <span className="shrink-0 pr-0.5 font-mono text-[9px] font-medium tracking-[0.08em] text-slate-500 uppercase sm:text-[10px]">
            Closed
          </span>
          {ZONE_IDS.map((zoneId) => (
            <Chip
              key={zoneId}
              tone="red"
              active={closed.includes(zoneId)}
              onClick={() => toggleZone(zoneId)}
            >
              {AIRSPACE_ZONES[zoneId].name}
            </Chip>
          ))}
        </div>
      </div>

      <div className="absolute right-2 bottom-2 left-2 rounded-xl border border-black/10 bg-white/95 px-2.5 py-2 shadow-sm backdrop-blur sm:right-auto sm:bottom-4 sm:left-4 sm:w-[400px] sm:px-3 sm:py-2.5">
        {analysis ? (
          <>
            <div className="flex items-baseline justify-between gap-3 font-mono text-[10px] text-slate-700 sm:text-[11px]">
              {detoured ? (
                <span className="font-semibold text-slate-950">
                  +{formatKm(analysis.extraKm)} · +
                  {formatAirspaceMinutes(analysis.extraMinutes)} · +
                  {(analysis.extraFuelKg / 1000).toFixed(1)} t fuel
                </span>
              ) : (
                <span className="font-semibold text-slate-950">
                  {analysis.feasible
                    ? "The great circle is clear"
                    : "No way around found"}
                </span>
              )}
              {detoured ? (
                <span className="text-red-600">
                  +{Math.round(analysis.extraShare * 100)}%
                </span>
              ) : null}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-3 font-mono text-[10px] text-slate-600 sm:text-[11px]">
              <span>
                <span className="mr-1 inline-block w-3 border-t-2 border-dashed border-slate-500 align-middle" />
                {formatKm(analysis.greatCircleKm)} ·{" "}
                {formatAirspaceMinutes(analysis.greatCircleMinutes)}
              </span>
              <span>
                <span className="mr-1 inline-block w-3 border-t-2 border-slate-950 align-middle" />
                {formatKm(analysis.routeKm)} ·{" "}
                {formatAirspaceMinutes(analysis.routeMinutes)}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-500">
              {detoured
                ? `Avoids ${analysis.blockedBy.map((zone) => zone.name).join(", ")}; +${Math.round(analysis.extraCo2Kg / 1000)} t CO₂ at 480 kt and 6 t/h.`
                : analysis.ignoredZones.length > 0
                  ? `${analysis.ignoredZones.map((zone) => zone.name).join(", ")} left out: the flight starts or ends there.`
                  : "Close more airspace to see the detour."}
            </p>
          </>
        ) : (
          <p className="font-mono text-[11px] text-slate-500">…</p>
        )}
      </div>
    </div>
  );
}
