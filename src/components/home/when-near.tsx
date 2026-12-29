"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Holds a map back until it is a screen away, then waits for a quiet moment
 * to start it. The first screen has a globe of its own to draw.
 */
export function WhenNear({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    let idle = 0;
    const hasIdle = "requestIdleCallback" in window;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const start = () => setNear(true);
        idle = hasIdle
          ? requestIdleCallback(start, { timeout: 600 })
          : window.setTimeout(start, 60);
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (hasIdle) cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, [near]);
  return (
    <div ref={ref} className={className}>
      {near ? children : null}
    </div>
  );
}
