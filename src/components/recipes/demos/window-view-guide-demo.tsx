"use client";

import { useMemo, useState } from "react";

import { Map } from "@/components/ui/map";
import {
  DayNightTerminator,
  FlightRoute,
  WindowViewGuide,
  WindowViewTimeline,
  type WindowViewGuideResult,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

import { FitRoutes } from "./fit-routes";

type DemoFlight = {
  label: string;
  from: string;
  to: string;
  /** Departure hour in UTC on the demo date */
  departureHour: number;
  durationMinutes: number;
  /** Map frame: keep it module level so FitRoutes doesn't refit each render */
  routes: readonly { from: string; to: string }[];
};

const DEMO_DATE = "2026-12-19";

function flight(
  label: string,
  from: string,
  to: string,
  departureHour: number,
  durationMinutes: number,
): DemoFlight {
  return {
    label,
    from,
    to,
    departureHour,
    durationMinutes,
    routes: [{ from, to }],
  };
}

/** Illustrative schedules, picked so each one has something on both sides. */
const FLIGHTS: readonly DemoFlight[] = [
  flight("TPE → NRT morning", "TPE", "NRT", 0.5, 190),
  flight("SFO → LHR evening", "SFO", "LHR", 23, 630),
  flight("LHR → SIN overnight", "LHR", "SIN", 21, 770),
  flight("FRA → SFO midday", "FRA", "SFO", 9, 690),
];

const FIT_PADDING = { top: 56, bottom: 40, left: 40, right: 40 };

function departureIso(hour: number) {
  const hours = Math.floor(hour);
  const minutes = Math.round((hour - hours) * 60);
  return `${DEMO_DATE}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00Z`;
}

export function WindowViewGuideDemo({
  className,
  mapClassName,
}: {
  className?: string;
  /** Extra classes for the map box, e.g. a shorter height in previews. */
  mapClassName?: string;
}) {
  const [flightIndex, setFlightIndex] = useState(0);
  const [departureHour, setDepartureHour] = useState(FLIGHTS[0].departureHour);
  const [progress, setProgress] = useState(0);
  const [guide, setGuide] = useState<WindowViewGuideResult | null>(null);

  const current = FLIGHTS[flightIndex];
  const departure = departureIso(departureHour);
  const time = useMemo(
    () =>
      new Date(departure).getTime() +
      progress * current.durationMinutes * 60_000,
    [current.durationMinutes, departure, progress],
  );

  return (
    <div
      className={cn(
        "grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_320px]",
        className,
      )}
    >
      <div
        className={cn(
          "relative h-80 min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#ececeb] sm:h-96 lg:h-[480px]",
          mapClassName,
        )}
      >
        <Map
          className="h-full w-full"
          center={[130, 35]}
          zoom={2}
          styles={mapStyles}
          renderWorldCopies
        >
          <FitRoutes
            routes={current.routes}
            padding={FIT_PADDING}
            maxZoom={4.5}
          />
          <DayNightTerminator time={time} showSun={false} opacity={0.24} />
          <FlightRoute
            key={flightIndex}
            from={current.from}
            to={current.to}
            showAirports
            showLabel
            width={2}
            opacity={0.9}
            hoverEffect={false}
            animate={{ progress, iconClassName: "text-orange-600" }}
          />
          <WindowViewGuide
            from={current.from}
            to={current.to}
            departure={departure}
            durationMinutes={current.durationMinutes}
            progress={progress}
            panel={false}
            onGuideChange={setGuide}
          />
        </Map>

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pr-3">
          {FLIGHTS.map((item, index) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setFlightIndex(index);
                setDepartureHour(item.departureHour);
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
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="rounded-xl border border-black/10 bg-white px-3 py-2.5 shadow-sm">
          <label className="flex items-center justify-between font-mono text-[11px] text-slate-700">
            <span>Departure</span>
            <span className="font-semibold text-slate-950">
              {departure.slice(11, 16)} UTC
            </span>
          </label>
          <input
            type="range"
            aria-label="Departure time (UTC)"
            min={0}
            max={47}
            value={Math.round(departureHour * 2)}
            onChange={(event) =>
              setDepartureHour(Number(event.target.value) / 2)
            }
            className="mt-1 w-full accent-slate-950"
          />
          <label className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-700">
            <span>In flight</span>
            <span className="font-semibold text-slate-950">
              {Math.round(progress * 100)}%
            </span>
          </label>
          <input
            type="range"
            aria-label="Flight progress"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(event) => setProgress(Number(event.target.value) / 1000)}
            className="mt-1 w-full accent-slate-950"
          />
        </div>
        {guide && (
          <WindowViewTimeline
            guide={guide}
            progress={progress}
            onSelectEvent={(event) => setProgress(event.progress)}
            className="bg-white"
          />
        )}
      </div>
    </div>
  );
}
