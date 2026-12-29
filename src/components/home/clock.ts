import { useEffect, useState, useSyncExternalStore } from "react";

import { getSunElevation } from "@/registry/flight-sun";

export type LngLat = [number, number];

const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that components can subscribe to without re-rendering the page. */
class Store {
  protected listeners = new Set<() => void>();
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  protected emit() {
    this.listeners.forEach((listener) => listener());
  }
}

/** The one clock that the globe, the time rail and the flights all read. */
class Clock extends Store {
  time = Date.now();
  live = true;
  /** Counts every new hand on the clock, so a delayed move can tell. */
  moves = 0;
  private frame = 0;

  private write(time: number) {
    this.time = time;
    this.emit();
  }

  /** Follow the real time while live; returns a stop function. */
  start() {
    const timer = setInterval(() => {
      if (this.live && !this.frame) this.write(Date.now());
    }, 20_000);
    return () => {
      clearInterval(timer);
      this.stop();
    };
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  set(time: number) {
    this.stop();
    this.moves++;
    this.live = false;
    this.write(time);
  }

  /** Runs the clock to `to`, so the night travels the hours in between. */
  run(to: number, ms: number, { from = this.time, live = false } = {}) {
    this.stop();
    this.moves++;
    this.live = live;
    if (ms <= 0 || prefersReducedMotion()) return this.write(to);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      this.frame = t < 1 ? requestAnimationFrame(step) : 0;
      this.write(from + (to - from) * ease(t));
    };
    this.frame = requestAnimationFrame(step);
  }

  goLive(ms = 1400) {
    const now = Date.now();
    // Drop whole days, so coming back from another date is not a strobe.
    this.run(now, ms, { from: now + ((this.time - now) % DAY), live: true });
  }

  /** The moment nearest `near` when the sun reads `hour` at a longitude. */
  solar(longitude: number, hour: number, near = this.time) {
    const offset = (longitude / 15) * HOUR;
    const midnight = Math.floor((near + offset) / DAY) * DAY - offset;
    const t = midnight + hour * HOUR;
    return [t - DAY, t, t + DAY].reduce((a, b) =>
      Math.abs(b - near) < Math.abs(a - near) ? b : a,
    );
  }
}

export const clock = new Clock();

export const useTime = () =>
  useSyncExternalStore(
    clock.subscribe,
    () => clock.time,
    () => 0,
  );
export const useLive = () =>
  useSyncExternalStore(
    clock.subscribe,
    () => clock.live,
    () => true,
  );

/** The clock at a few steps a second, for layers that are costly to repaint. */
export function useCoarseTime(interval: number) {
  const [time, setTime] = useState(() => clock.time);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = clock.subscribe(() => {
      timer ??= setTimeout(() => {
        timer = null;
        setTime(clock.time);
      }, interval);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [interval]);
  return time;
}

/** Progress of the flight you ride along with, from 0 to 1. */
class Playhead extends Store {
  progress = 0;
  set(progress: number) {
    this.progress = Math.min(1, Math.max(0, progress));
    this.emit();
  }
}

export const playhead = new Playhead();
export const useProgress = () =>
  useSyncExternalStore(
    playhead.subscribe,
    () => playhead.progress,
    () => 0,
  );

/** Sky colour for a sun elevation, from midnight to noon. */
const SKY: readonly [number, readonly [number, number, number]][] = [
  [-40, [10, 15, 34]],
  [-14, [22, 31, 66]],
  [-6, [74, 62, 112]],
  [-1, [214, 110, 92]],
  [5, [246, 178, 120]],
  [16, [158, 196, 226]],
  [50, [206, 228, 244]],
];

export function skyColor(at: LngLat, time: number) {
  const elevation = getSunElevation(at, time);
  const upper = SKY.findIndex(([limit]) => limit > elevation);
  if (upper <= 0) {
    return `rgb(${SKY[upper === 0 ? 0 : SKY.length - 1][1].join(" ")})`;
  }
  const [a, from] = SKY[upper - 1];
  const [b, to] = SKY[upper];
  const t = (elevation - a) / (b - a);
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * t)).join(" ")})`;
}
