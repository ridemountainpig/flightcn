"use client";

import { useEffect } from "react";

/**
 * Puts a theme class on <html> while the page is mounted, so the flight
 * components' theme-aware strokes and dots match a dark page.
 */
export function DocumentTheme({ theme }: { theme: "light" | "dark" }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add(theme);
    return () => root.classList.remove(theme);
  }, [theme]);
  return null;
}
