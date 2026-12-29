"use client";

import { useEffect, useRef } from "react";

/** A small deterministic generator, so the sky is the same on every visit. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** A still field of stars behind the globe; the stylesheet hides it by day. */
export function Stars() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.scale(ratio, ratio);
      const next = random(20261229);
      const count = Math.round((width * height) / 5200);
      for (let i = 0; i < count; i += 1) {
        const size = 0.35 + next() ** 6 * 1.1;
        context.globalAlpha = 0.18 + next() * 0.5;
        context.fillStyle = next() > 0.8 ? "#ffe3bd" : "#dfe9ff";
        context.beginPath();
        context.arc(next() * width, next() * height, size, 0, Math.PI * 2);
        context.fill();
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  return <canvas ref={ref} className="home-stars" />;
}
