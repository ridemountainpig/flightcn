"use client";

import { useEffect, useState } from "react";

import { useReducedMotion } from "framer-motion";

import { Map } from "@/components/ui/map";
import {
  FlightAltitudeProfile,
  FlightAltitudeProfileMarkers,
  FlightRoute,
  type FlightAltitudeProfileResult,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

import { FitRoutes } from "./fit-routes";

/** Routes over high ground; durations are illustrative schedules. */
const FLIGHTS = [
  { key: "KTM-PEK", from: "KTM", to: "PEK", durationMinutes: 330 },
  { key: "DEL-LHR", from: "DEL", to: "LHR", durationMinutes: 560 },
  { key: "SFO-DEN", from: "SFO", to: "DEN", durationMinutes: 150 },
  { key: "LIM-LPB", from: "LIM", to: "LPB", durationMinutes: 115 },
] as const;

const FIT_PADDING = { top: 56, bottom: 40, left: 48, right: 48 };
/** Module-level route lists so FitRoutes only refits when the flight changes. */
const FIT_ROUTES = Object.fromEntries(
  FLIGHTS.map((flight) => [flight.key, [{ from: flight.from, to: flight.to }]]),
);

export function AltitudeProfileDemo({ className }: { className?: string }) {
  const reducedMotion = useReducedMotion();
  const [flightKey, setFlightKey] = useState<string>(FLIGHTS[0].key);
  const [progress, setProgress] = useState(0.3);
  const [playing, setPlaying] = useState(true);
  const [profile, setProfile] = useState<FlightAltitudeProfileResult | null>(
    null,
  );
  const flight =
    FLIGHTS.find((candidate) => candidate.key === flightKey) ?? FLIGHTS[0];

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const timer = setInterval(
      () =>
        setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + 0.002))),
      60,
    );
    return () => clearInterval(timer);
  }, [playing, reducedMotion]);

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="relative h-64 min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#ececeb] sm:h-80 lg:h-[380px]">
        <Map
          className="h-full w-full"
          scrollZoom={false}
          center={[100, 30]}
          zoom={3}
          styles={mapStyles}
        >
          <FitRoutes
            routes={FIT_ROUTES[flight.key]}
            padding={FIT_PADDING}
            maxZoom={5}
          />
          <FlightRoute
            key={`route-${flight.key}`}
            from={flight.from}
            to={flight.to}
            showAirports
            showLabel
            hoverEffect={false}
            animate={{ progress, iconClassName: "text-sky-700" }}
          />
          <FlightAltitudeProfileMarkers
            key={`markers-${flight.key}`}
            from={flight.from}
            to={flight.to}
            profile={profile}
            progress={progress}
          />
        </Map>
        <div className="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1.5">
          {FLIGHTS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => {
                if (option.key === flight.key) return;
                setFlightKey(option.key);
                setProfile(null);
                setProgress(0.3);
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
        {reducedMotion ? null : (
          <button
            type="button"
            onClick={() => setPlaying((value) => !value)}
            className="absolute right-3 bottom-3 rounded-full border border-black/10 bg-white/95 px-2.5 py-1 font-mono text-[11px] text-slate-700 shadow-sm backdrop-blur hover:bg-white"
          >
            {playing ? "Pause" : "Play"}
          </button>
        )}
      </div>

      <FlightAltitudeProfile
        key={flight.key}
        from={flight.from}
        to={flight.to}
        durationMinutes={flight.durationMinutes}
        progress={progress}
        onProgressChange={(value) => {
          setPlaying(false);
          setProgress(value);
        }}
        onProfileChange={setProfile}
        className="border-black/8 bg-white"
      />
    </div>
  );
}
