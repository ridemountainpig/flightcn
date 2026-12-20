"use client";

import { useEffect } from "react";
import { Moon, Sun } from "lucide-react";

import { THEME_STORAGE_KEY, type ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

function currentTheme(): ThemePreference {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/**
 * A choice made on this page when it could not be saved (private mode).
 * Shared by every mounted toggle, so the system theme never overrides it.
 */
let unsavedChoice: ThemePreference | null = null;

function hasManualChoice() {
  if (unsavedChoice) return true;
  try {
    return Boolean(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return false;
  }
}

function applyTheme(theme: ThemePreference) {
  const root = document.documentElement.classList;
  root.remove("light", "dark");
  root.add(theme);
}

/** Switches between day and night; follows the system until it is used. */
export function ThemeToggle({ className }: { className?: string }) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = (event: MediaQueryListEvent) => {
      if (hasManualChoice()) return;
      applyTheme(event.matches ? "dark" : "light");
    };
    media.addEventListener("change", onSystem);
    return () => media.removeEventListener("change", onSystem);
  }, []);

  return (
    <button
      type="button"
      onClick={() => {
        const next = currentTheme() === "dark" ? "light" : "dark";
        applyTheme(next);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, next);
          unsavedChoice = null;
        } catch {
          // Private mode: the choice lasts for this page only.
          unsavedChoice = next;
        }
      }}
      aria-label="Toggle day and night theme"
      title="Toggle day and night theme"
      className={cn(
        "pressable inline-flex size-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-950",
        className,
      )}
    >
      {/* Both icons render on the server; CSS shows the one for the theme. */}
      <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      <Moon className="size-4 dark:hidden" aria-hidden="true" />
    </button>
  );
}
