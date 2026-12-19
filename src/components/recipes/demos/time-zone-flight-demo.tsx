"use client";

import { useEffect, useState } from "react";

import { useReducedMotion } from "framer-motion";

import { Map } from "@/components/ui/map";
import {
  FlightRoute,
  FlightTimeZoneCrossings,
  FlightTimeZoneStrip,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

import { FitRoutes } from "./fit-routes";

/** Illustrative schedules: departure is local time at the origin. */
const FLIGHTS = [
  {
    key: "TPE-LAX",
    from: "TPE",
    to: "LAX",
    departure: "2026-12-17T23:40",
    durationMinutes: 690,
  },
  {
    key: "LAX-TPE",
    from: "LAX",
    to: "TPE",
    departure: "2026-12-17T23:50",
    durationMinutes: 855,
  },
  {
    key: "LHR-SIN",
    from: "LHR",
    to: "SIN",
    departure: "2026-12-17T21:10",
    durationMinutes: 770,
  },
  {
    key: "JFK-LHR",
    from: "JFK",
    to: "LHR",
    departure: "2026-12-17T19:00",
    durationMinutes: 415,
  },
] as const;

const FIT_PADDING = { top: 48, bottom: 32, left: 48, right: 48 };
/** Module-level route lists so FitRoutes only refits when the flight changes. */
const FIT_ROUTES = Object.fromEntries(
  FLIGHTS.map((flight) => [flight.key, [{ from: flight.from, to: flight.to }]]),
);

export function TimeZoneFlightDemo({
  className,
  mapClassName,
}: {
  className?: string;
  /** Extra classes for the map box, e.g. a shorter height in previews. */
  mapClassName?: string;
}) {
  const reducedMotion = useReducedMotion();
  const [flightKey, setFlightKey] = useState<string>(FLIGHTS[0].key);
  const [progress, setProgress] = useState(0.38);
  const [playing, setPlaying] = useState(true);
  const flight =
    FLIGHTS.find((candidate) => candidate.key === flightKey) ?? FLIGHTS[0];

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const timer = setInterval(
      () =>
        setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + 0.003))),
      60,
    );
    return () => clearInterval(timer);
  }, [playing, reducedMotion]);

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div
        className={cn(
          "relative h-64 min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#ececeb] sm:h-80 lg:h-[380px]",
          mapClassName,
        )}
      >
        <Map
          className="h-full w-full"
          center={[180, 35]}
          zoom={1.4}
          styles={mapStyles}
          renderWorldCopies
        >
          <FitRoutes routes={FIT_ROUTES[flight.key]} padding={FIT_PADDING} />
          <FlightTimeZoneCrossings
            key={flight.key}
            from={flight.from}
            to={flight.to}
            durationMinutes={flight.durationMinutes}
          />
          <FlightRoute
            key={`route-${flight.key}`}
            from={flight.from}
            to={flight.to}
            showAirports
            showLabel
            animate={{ progress }}
          />
        </Map>
        <div className="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1.5">
          {FLIGHTS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => {
                setFlightKey(option.key);
                setProgress(0.38);
              }}
              aria-pressed={option.key === flight.key}
              className={cn(
                "rounded-full border px-2.5 py-1 font-mono text-[11px] shadow-sm backdrop-blur transition-colors",
                option.key === flight.key
                  ? "border-slate-950 bg-slate-950 text-white"
                  : "border-black/10 bg-white/95 text-slate-700 hover:bg-white",
              )}
            >
              {option.from} → {option.to}
            </button>
          ))}
        </div>
      </div>

      <FlightTimeZoneStrip
        from={flight.from}
        to={flight.to}
        departure={flight.departure}
        durationMinutes={flight.durationMinutes}
        progress={progress}
        className="border-black/8 bg-white"
      />

      <label className="flex items-center gap-3 px-1 font-mono text-[11px] text-slate-500">
        <span className="shrink-0">Scrub flight</span>
        <input
          type="range"
          aria-label="Flight progress"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(event) => {
            setPlaying(false);
            setProgress(Number(event.target.value) / 1000);
          }}
          className="w-full accent-slate-900"
        />
      </label>
    </div>
  );
}
