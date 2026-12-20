"use client";

import { useEffect, useState } from "react";

import { useReducedMotion } from "framer-motion";

import { Map } from "@/components/ui/map";
import {
  FlightChaseCamera,
  FlightTracker,
  type FlightChaseCameraMode,
} from "@/registry/flight";
import { mapStyles } from "@/components/home/home-config";
import { cn } from "@/lib/utils";

const FLIGHTS = [
  { key: "TPE-SFO", from: "TPE", to: "SFO", altitude: 38000, speed: 492 },
  { key: "LHR-JFK", from: "LHR", to: "JFK", altitude: 36000, speed: 478 },
  { key: "SYD-SCL", from: "SYD", to: "SCL", altitude: 39000, speed: 505 },
] as const;

/** Stable projection object so the map doesn't reset it on every render. */
const GLOBE = { type: "globe" } as const;

export function ChaseCameraDemo({ className }: { className?: string }) {
  const reducedMotion = useReducedMotion();
  const [flightKey, setFlightKey] = useState<string>(FLIGHTS[0].key);
  const [progress, setProgress] = useState(0.18);
  const [playing, setPlaying] = useState(true);
  const [mode, setMode] = useState<FlightChaseCameraMode>("chase");
  const [locked, setLocked] = useState(true);
  const flight =
    FLIGHTS.find((candidate) => candidate.key === flightKey) ?? FLIGHTS[0];

  useEffect(() => {
    if (!playing || reducedMotion) return;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      // A full flight in about 70 seconds.
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      setProgress((value) => (value >= 1 ? 0 : Math.min(1, value + dt / 70)));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, reducedMotion]);

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex gap-1.5 overflow-x-auto px-1">
        {FLIGHTS.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => {
              setFlightKey(option.key);
              setProgress(0.18);
              setLocked(true);
            }}
            aria-pressed={option.key === flight.key}
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 font-mono text-[11px] shadow-sm backdrop-blur transition-colors",
              option.key === flight.key
                ? "border-slate-950 bg-slate-950 text-white"
                : "border-black/10 bg-white/95 text-slate-700 hover:bg-white",
            )}
          >
            {option.from} → {option.to}
          </button>
        ))}
      </div>
      <div className="relative h-72 min-w-0 overflow-hidden rounded-xl border border-black/8 bg-[#0b1020] sm:h-96 lg:h-[440px]">
        <Map
          className="h-full w-full"
          scrollZoom={false}
          center={[121.2, 25]}
          zoom={4}
          pitch={60}
          styles={mapStyles}
          projection={GLOBE}
        >
          <FlightTracker
            key={flight.key}
            from={flight.from}
            to={flight.to}
            progress={progress}
            altitude={flight.altitude}
            speed={flight.speed}
            showLabel={false}
          />
          <FlightChaseCamera
            from={flight.from}
            to={flight.to}
            progress={progress}
            mode={mode}
            onModeChange={setMode}
            locked={locked}
            onLockedChange={setLocked}
            controlsPosition="top-right"
          />
        </Map>
        {!locked ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <span className="rounded-full bg-slate-950/85 px-3 py-1 font-mono text-[11px] text-white shadow">
              You have the camera · press Re-lock to follow again
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-3 px-1 font-mono text-[11px] text-slate-500">
        <button
          type="button"
          onClick={() => setPlaying((value) => !value)}
          disabled={Boolean(reducedMotion)}
          title={
            reducedMotion
              ? "Playback is off because your system asks for reduced motion. Drag the slider to move the flight."
              : undefined
          }
          className="shrink-0 rounded-full border border-black/10 bg-white px-2.5 py-1 text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {playing && !reducedMotion ? "Pause" : "Play"}
        </button>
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
        <span className="w-10 shrink-0 text-right tabular-nums">
          {Math.round(progress * 100)}%
        </span>
      </div>
    </div>
  );
}
