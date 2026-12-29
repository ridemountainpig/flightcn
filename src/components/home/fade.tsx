"use client";

import { useEffect, useState, type ReactNode } from "react";

/** MapLibre's own paint transitions last 300 ms; stay for all of it. */
const LINGER = 340;

/**
 * Keeps a scene's layers on the map while they fade: they mount unseen, get
 * `shown` on the next frame, and leave once they have faded out.
 */
export function Fade({
  on,
  children,
}: {
  on: boolean;
  children: (shown: boolean) => ReactNode;
}) {
  const [present, setPresent] = useState(false);
  useEffect(() => {
    if (!on) {
      const timer = setTimeout(() => setPresent(false), LINGER);
      return () => clearTimeout(timer);
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setPresent(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [on]);
  return on || present ? children(on && present) : null;
}
