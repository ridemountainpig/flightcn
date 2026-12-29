"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { clock, DAY, skyColor, useLive, useTime, type LngLat } from "./clock";

const formatClock = (time: number) =>
  new Date(time).toISOString().slice(11, 16);
const formatDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/**
 * One UTC day as a strip of sky. The colours show what the middle of the
 * globe sees at each hour, so you can aim for its sunrise or its midnight.
 */
export function TimeRail({ getCenter }: { getCenter: () => LngLat }) {
  const time = useTime();
  const live = useLive();
  const day = Math.floor(time / DAY) * DAY;
  const minutes = Math.floor((time - day) / 60_000);
  const [at, setAt] = useState<LngLat>(getCenter);
  const [used, setUsed] = useState(false);
  const read = useRef(getCenter);
  useEffect(() => {
    read.current = getCenter;
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const next = read.current();
      setAt((old) =>
        Math.abs(old[0] - next[0]) + Math.abs(old[1] - next[1]) > 1.5
          ? next
          : old,
      );
    }, 200);
    return () => clearInterval(timer);
  }, []);

  // The clock ticks every frame while it runs; the day's sky does not.
  const sky = useMemo(() => {
    const stops = Array.from({ length: 49 }, (_, i) =>
      skyColor(at, day + (i / 48) * DAY),
    );
    return { backgroundImage: `linear-gradient(90deg, ${stops.join(",")})` };
  }, [at, day]);

  return (
    <div className="home-rail">
      <div className="home-rail-read">
        <output htmlFor="home-time">
          {formatClock(time)} <span>UTC</span>
        </output>
        <span>{formatDay.format(time)}</span>
      </div>
      <div className="home-rail-track">
        {used ? null : (
          <span className="home-rail-tip" aria-hidden="true">
            Drag to change the time
          </span>
        )}
        <div className="home-rail-sky" style={sky} />
        <div
          className="home-rail-needle"
          style={{ left: `${((time - day) / DAY) * 100}%` }}
        />
        <input
          id="home-time"
          type="range"
          min={0}
          max={1439}
          value={minutes}
          aria-label="Time of day"
          aria-valuetext={`${formatClock(time)} UTC, ${formatDay.format(time)}`}
          onChange={(event) => {
            setUsed(true);
            clock.set(day + Number(event.target.value) * 60_000);
          }}
        />
      </div>
      <button
        type="button"
        className="home-chip pressable"
        aria-pressed={live}
        onClick={() => clock.goLive()}
      >
        Now
      </button>
    </div>
  );
}
