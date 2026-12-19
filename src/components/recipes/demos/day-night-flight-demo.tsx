"use client";

import { useEffect, useMemo, useState } from "react";

import { useReducedMotion } from "framer-motion";

import { Map } from "@/components/ui/map";
import {
  DayNightTerminator,
  FlightRoute,
  type SunEvent,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

import { FitRoutes } from "./fit-routes";

type DemoFlight = {
  label: string;
  from: string;
  to: string;
  /** Departure in UTC */
  departure: string;
  durationMinutes: number;
};

/** Overnight schedules where the sun rises (and sometimes sets) en route. */
const FLIGHTS: readonly DemoFlight[] = [
  {
    label: "TPE → LAX red-eye",
    from: "TPE",
    to: "LAX",
    departure: "2026-12-17T15:40:00Z",
    durationMinutes: 690,
  },
  {
    label: "LHR → SIN overnight",
    from: "LHR",
    to: "SIN",
    departure: "2026-12-17T21:10:00Z",
    durationMinutes: 770,
  },
  {
    label: "LAX → SYD overnight",
    from: "LAX",
    to: "SYD",
    departure: "2026-12-18T06:30:00Z",
    durationMinutes: 900,
  },
];

/** Bottom padding clears the timeline panel. */
const FIT_PADDING = { top: 64, bottom: 120, left: 48, right: 48 };

function formatElapsed(minutes: number) {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
}

function formatUtc(timestamp: number) {
  return `${new Date(timestamp).toISOString().slice(11, 16)} UTC`;
}

export function DayNightFlightDemo({
  className,
  mapClassName,
}: {
  className?: string;
  /** Extra classes for the map box, e.g. a shorter height in previews. */
  mapClassName?: string;
}) {
  const reducedMotion = useReducedMotion();
  const [flightIndex, setFlightIndex] = useState(0);
  const [progress, setProgress] = useState(0.35);
  const [playing, setPlaying] = useState(true);
  const [events, setEvents] = useState<SunEvent[]>([]);

  const flight = FLIGHTS[flightIndex];
  const routes = useMemo(
    () => [{ from: flight.from, to: flight.to }],
    [flight],
  );
  const departure = new Date(flight.departure).getTime();
  const elapsedMinutes = progress * flight.durationMinutes;
  const time = departure + elapsedMinutes * 60_000;
  const isPlaying = playing && !reducedMotion;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(
      () =>
        setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + 0.004))),
      60,
    );
    return () => clearInterval(timer);
  }, [isPlaying]);

  return (
    <div
      className={cn(
        "relative h-80 min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#ececeb] sm:h-96 lg:h-[480px]",
        mapClassName,
        className,
      )}
    >
      <Map
        className="h-full w-full"
        center={[180, 30]}
        zoom={1.5}
        styles={mapStyles}
        renderWorldCopies
      >
        <FitRoutes routes={routes} padding={FIT_PADDING} maxZoom={2.6} />
        <DayNightTerminator time={time} />
        <FlightRoute
          key={flightIndex}
          from={flight.from}
          to={flight.to}
          showAirports
          showLabel
          width={2}
          opacity={0.9}
          hoverEffect={false}
          animate={{ progress, iconClassName: "text-orange-600" }}
          sunEvents={{
            departure: flight.departure,
            durationMinutes: flight.durationMinutes,
            onEventsChange: setEvents,
          }}
        />
      </Map>

      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
        {FLIGHTS.map((item, index) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setFlightIndex(index);
              setProgress(0);
            }}
            className={cn(
              "rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.08em] uppercase shadow-sm backdrop-blur transition-colors",
              index === flightIndex
                ? "border-slate-950 bg-slate-950 text-white"
                : "border-black/10 bg-white/95 text-slate-700 hover:bg-white",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="absolute right-3 bottom-3 left-3 rounded-xl border border-black/10 bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur sm:right-auto sm:bottom-4 sm:left-4 sm:w-[380px]">
        <div className="flex items-center justify-between gap-3 font-mono text-[11px] text-slate-700">
          <span>
            <span className="font-semibold text-slate-950">
              {formatElapsed(elapsedMinutes)}
            </span>{" "}
            after takeoff
          </span>
          <span>{formatUtc(time)}</span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((value) => !value)}
            disabled={!!reducedMotion}
            className="rounded-md border border-black/10 px-2 py-0.5 font-mono text-[10px] text-slate-700 uppercase hover:bg-slate-50 disabled:opacity-40"
          >
            {isPlaying ? "Pause" : "Play"}
          </button>
          <div className="relative flex-1">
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
              className="w-full accent-slate-950"
            />
            {events.map((event) => (
              <span
                key={`${event.type}-${event.progress}`}
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 size-1.5 -translate-x-1/2 rounded-full bg-amber-500"
                style={{ left: `${event.progress * 100}%` }}
              />
            ))}
          </div>
        </div>
        <p className="mt-1.5 truncate text-[11px] text-slate-500">
          {events.length === 0
            ? "No sunrise or sunset on this schedule."
            : events
                .map(
                  (event) =>
                    `${event.type === "sunrise" ? "Sunrise" : "Sunset"} at ${formatElapsed(event.minutesAfterDeparture)} on the ${event.side}`,
                )
                .join(" · ")}
        </p>
      </div>
    </div>
  );
}
