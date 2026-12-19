"use client";

import {
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { MapMarker, MarkerContent } from "@/components/ui/map";
import { cn } from "@/lib/utils";

import type { AirportRef } from "./flight-airports";
import { resolveAirport } from "./flight-airports-utils";
import {
  DEFAULT_ALTITUDE_PROFILE_SAMPLES,
  FEET_PER_METER,
  fetchTerrainElevation,
  getAltitudeProfileAt,
  getFlightAltitudeProfile,
  type AltitudeProfilePhase,
  type AltitudeProfileReading,
  type FlightAltitudeProfileOptions,
  type FlightAltitudeProfileResult,
} from "./flight-altitude-profile";
import { sampleGreatCircle } from "./flight-etops";

export type AltitudeUnit = "ft" | "m";

const PHASE_LABEL: Record<AltitudeProfilePhase, string> = {
  climb: "Climb",
  cruise: "Cruise",
  descent: "Descent",
};

const PHASE_CLASS: Record<AltitudeProfilePhase, string> = {
  climb: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  cruise: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  descent: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

function formatAltitude(feet: number, unit: AltitudeUnit) {
  const value = unit === "m" ? feet / FEET_PER_METER : feet;
  const rounded = Math.round(value / 10) * 10;
  return `${rounded.toLocaleString("en-US")} ${unit}`;
}

function formatKm(km: number) {
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

function formatMinutes(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}m`;
  return `${hours}h ${String(rest).padStart(2, "0")}m`;
}

/** Round an axis maximum up to a tidy value in the display unit. */
function niceAxis(maxFeet: number, unit: AltitudeUnit) {
  const max = unit === "m" ? maxFeet / FEET_PER_METER : maxFeet;
  const step =
    unit === "m"
      ? max > 6_000
        ? 3_000
        : 1_000
      : max > 20_000
        ? 10_000
        : 5_000;
  const top = Math.max(step, Math.ceil((max * 1.08) / step) * step);
  const ticks: number[] = [];
  for (let value = step; value < top; value += step) ticks.push(value);
  const toFeet = (value: number) =>
    unit === "m" ? value * FEET_PER_METER : value;
  return {
    topFeet: toFeet(top),
    ticks: ticks.map((value) => ({
      feet: toFeet(value),
      label:
        unit === "m"
          ? `${(value / 1000).toLocaleString("en-US")}k m`
          : `${value / 1000}k ft`,
    })),
  };
}

function routeKey(ref: AirportRef) {
  return typeof ref === "string" ? ref.toUpperCase() : ref.join(",");
}

type ProfileInput = Omit<FlightAltitudeProfileOptions, "terrain"> & {
  terrain?: readonly number[];
};

/**
 * Memoised profile; array props are keyed by value so a new array with the
 * same numbers does not recompute.
 */
function useProfile(
  from: AirportRef,
  to: AirportRef,
  options: ProfileInput,
): FlightAltitudeProfileResult | null {
  const key = JSON.stringify([routeKey(from), routeKey(to), options]);
  return useMemo(() => {
    try {
      return getFlightAltitudeProfile(from, to, options);
    } catch (error) {
      console.warn(error);
      return null;
    }
    // The key covers from, to and every option by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

type TerrainState =
  | { key: string; status: "loading" }
  | { key: string; status: "ready"; values: number[] }
  | { key: string; status: "error" };

/** Ground elevation along the route from Open-Meteo, once per route. */
function useOpenMeteoTerrain(
  from: AirportRef,
  to: AirportRef,
  count: number,
  enabled: boolean,
  endpoint: string | undefined,
) {
  const key = `${routeKey(from)}|${routeKey(to)}|${count}|${endpoint ?? ""}`;
  const [state, setState] = useState<TerrainState | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let points: [number, number][];
    try {
      points = sampleGreatCircle(
        resolveAirport(from),
        resolveAirport(to),
        count,
      );
    } catch {
      return;
    }
    const controller = new AbortController();
    setState({ key, status: "loading" });
    fetchTerrainElevation(points, { endpoint, signal: controller.signal })
      .then((values) => setState({ key, status: "ready", values }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.warn(error);
        setState({ key, status: "error" });
      });
    return () => controller.abort();
    // `key` stands in for from, to, count and endpoint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  if (!enabled || !state || state.key !== key) {
    return { status: enabled ? ("loading" as const) : ("off" as const) };
  }
  return state;
}

export type FlightAltitudeProfileProps = {
  /** Departure airport: IATA code or [longitude, latitude] */
  from: AirportRef;
  /** Arrival airport: IATA code or [longitude, latitude] */
  to: AirportRef;
  /** Cruise altitude in feet (default: 37,000) */
  cruiseAltitudeFt?: number;
  /**
   * Your own aircraft altitudes in feet, evenly spaced from takeoff to
   * landing. Replaces the modelled climb, cruise and descent.
   */
  altitudes?: readonly number[];
  /**
   * Ground under the route: "open-meteo" fetches it from Open-Meteo's free
   * elevation API, an array gives elevations in meters evenly spaced from
   * origin to destination, false hides it (default: "open-meteo")
   */
  terrain?: "open-meteo" | readonly number[] | false;
  /** Elevation endpoint for terrain="open-meteo" */
  terrainEndpoint?: string;
  /** Time in the air, in minutes. Estimated from distance when omitted. */
  durationMinutes?: number;
  /** Climb gradient in nautical miles per 1,000 ft (default: 3.5) */
  climbNmPer1000Ft?: number;
  /** Descent gradient in nautical miles per 1,000 ft (default: 3) */
  descentNmPer1000Ft?: number;
  /** Points along the route for a modelled profile (default: 160, at least 16) */
  samples?: number;
  /**
   * Selected point from 0 (takeoff) to 1 (landing). Pass it with
   * `onProgressChange` to drive a map marker from the profile.
   */
  progress?: number;
  /** Called while the pointer moves over the profile, on drag and on arrow keys */
  onProgressChange?: (progress: number) => void;
  /** Units for altitudes (default: "ft") */
  units?: AltitudeUnit;
  /** Chart height in pixels (default: 132) */
  height?: number;
  /** One-line readout instead of the four stats, for overlays (default: false) */
  compact?: boolean;
  /** Additional CSS classes for the card */
  className?: string;
  /** Called with the computed profile, again once terrain arrives */
  onProfileChange?: (profile: FlightAltitudeProfileResult) => void;
};

function Stat({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-muted-foreground truncate text-[10px] tracking-wide uppercase">
        {label}
      </span>
      <span
        className={cn(
          "truncate text-sm font-semibold tabular-nums sm:text-base",
          muted && "text-muted-foreground font-normal",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function describeReading(
  reading: AltitudeProfileReading,
  unit: AltitudeUnit,
): string {
  const parts = [
    `${PHASE_LABEL[reading.phase]}, ${formatAltitude(reading.altitudeFt, unit)}`,
  ];
  if (reading.clearanceFt !== null) {
    parts.push(`${formatAltitude(reading.clearanceFt, unit)} above the ground`);
  }
  parts.push(
    reading.distanceToDescentKm !== null
      ? `${formatKm(reading.distanceToDescentKm)} to top of descent`
      : `${formatKm(reading.distanceToGoKm)} to go`,
  );
  return parts.join(", ");
}

/**
 * The flight's vertical profile under the map: altitude, the ground below,
 * top of climb and top of descent. Hover, drag or use the arrow keys to read
 * altitude, height above the ground and the distance to the top of descent
 * at any point; `onProgressChange` lets a map marker follow along.
 */
function FlightAltitudeProfile({
  from,
  to,
  cruiseAltitudeFt,
  altitudes,
  terrain = "open-meteo",
  terrainEndpoint,
  durationMinutes,
  climbNmPer1000Ft,
  descentNmPer1000Ft,
  samples,
  progress,
  onProgressChange,
  units = "ft",
  height = 132,
  compact = false,
  className,
  onProfileChange,
}: FlightAltitudeProfileProps) {
  const sampleCount = Math.max(
    2,
    Math.round(
      altitudes?.length ?? samples ?? DEFAULT_ALTITUDE_PROFILE_SAMPLES,
    ),
  );
  const fetched = useOpenMeteoTerrain(
    from,
    to,
    sampleCount,
    terrain === "open-meteo",
    terrainEndpoint,
  );
  const terrainValues = Array.isArray(terrain)
    ? (terrain as readonly number[])
    : fetched.status === "ready"
      ? fetched.values
      : undefined;
  const profile = useProfile(from, to, {
    cruiseAltitudeFt,
    altitudes,
    terrain: terrainValues,
    durationMinutes,
    climbNmPer1000Ft,
    descentNmPer1000Ft,
    samples,
  });

  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);

  useEffect(() => {
    if (profile) onProfileChange?.(profile);
    // Notify only when the profile itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const axis = useMemo(() => {
    if (!profile) return null;
    const highest = Math.max(
      profile.cruiseAltitudeFt,
      profile.highestTerrain?.terrainFt ?? 0,
    );
    // Land below sea level (the Dead Sea shore, -1,400 ft) shows; ocean
    // depths from a bathymetry source would squash the chart, so they clip.
    const lowest = Math.max(
      -1_500,
      Math.min(0, ...profile.samples.map((sample) => sample.terrainFt ?? 0)),
    );
    return { ...niceAxis(highest, units), bottomFeet: lowest };
  }, [profile, units]);

  const paths = useMemo(() => {
    if (!profile || !axis) return null;
    const span = axis.topFeet - axis.bottomFeet;
    const y = (feet: number) =>
      Math.min(100, Math.max(0, (1 - (feet - axis.bottomFeet) / span) * 100));
    const toPoint = (progressValue: number, feet: number) =>
      `${(progressValue * 1000).toFixed(2)},${y(feet).toFixed(3)}`;
    const altitudeLine = profile.samples
      .map(
        (sample, index) =>
          `${index === 0 ? "M" : "L"}${toPoint(sample.progress, sample.altitudeFt)}`,
      )
      .join("");
    const altitudeArea = `${altitudeLine}L1000,100L0,100Z`;
    const terrainLine = profile.hasTerrain
      ? profile.samples
          .map(
            (sample, index) =>
              `${index === 0 ? "M" : "L"}${toPoint(sample.progress, sample.terrainFt ?? 0)}`,
          )
          .join("")
      : null;
    return {
      y,
      altitudeLine,
      altitudeArea,
      terrainLine,
      terrainArea: terrainLine ? `${terrainLine}L1000,100L0,100Z` : null,
      seaLevel: y(0),
    };
  }, [profile, axis]);

  if (!profile || !axis || !paths) return null;

  const controlled = progress !== undefined;
  const selected = controlled ? Math.min(1, Math.max(0, progress)) : pinned;
  const shown = hover ?? selected;
  const reading = shown === null ? null : getAltitudeProfileAt(profile, shown);
  const fromCode = typeof from === "string" ? from.toUpperCase() : "ORIG";
  const toCode = typeof to === "string" ? to.toUpperCase() : "DEST";
  const terrainStatus = Array.isArray(terrain)
    ? "ready"
    : terrain === false
      ? "off"
      : fetched.status;

  const select = (value: number) => {
    const clamped = Math.min(1, Math.max(0, value));
    if (!controlled) setPinned(clamped);
    onProgressChange?.(clamped);
  };
  const progressFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const value = progressFromPointer(event);
    setHover(value);
    if (event.buttons > 0 && !controlled) setPinned(value);
    onProgressChange?.(value);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const value = progressFromPointer(event);
    setHover(value);
    select(value);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = shown ?? 0;
    const step = event.shiftKey ? 0.1 : 0.01;
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowUp")
      next = current + step;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown")
      next = current - step;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = 1;
    if (event.key === "PageUp") next = current + 0.1;
    if (event.key === "PageDown") next = current - 0.1;
    if (next === null) return;
    event.preventDefault();
    setHover(null);
    select(next);
  };

  const toc = profile.topOfClimb;
  const tod = profile.topOfDescent;
  const cursorLeft = shown === null ? null : `${shown * 100}%`;
  const terrainLabel =
    terrainStatus === "loading"
      ? "Loading terrain…"
      : terrainStatus === "error"
        ? "Terrain unavailable"
        : null;

  return (
    <div
      className={cn(
        "border-border bg-card text-card-foreground w-full min-w-0 rounded-xl border p-3.5 shadow-sm sm:p-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-muted-foreground font-mono text-[11px] tracking-wide uppercase">
            {fromCode} → {toCode} · Altitude
          </span>
          {reading ? (
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] leading-none font-medium",
                PHASE_CLASS[reading.phase],
              )}
            >
              {PHASE_LABEL[reading.phase]}
            </span>
          ) : null}
        </div>
        <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
          {compact && reading ? (
            <>
              <span className="text-foreground font-semibold">
                {formatAltitude(reading.altitudeFt, units)}
              </span>
              {reading.clearanceFt !== null
                ? ` · ${formatAltitude(reading.clearanceFt, units)} AGL`
                : ""}
              {reading.distanceToDescentKm !== null
                ? ` · TOD in ${formatKm(reading.distanceToDescentKm)}`
                : ` · ${formatKm(reading.distanceToGoKm)} to go`}
            </>
          ) : reading ? (
            `${formatKm(reading.distanceKm)} · ${formatMinutes(reading.minutesElapsed)} after takeoff`
          ) : (
            `${formatKm(profile.distanceKm)} · ${formatMinutes(profile.durationMinutes)}`
          )}
        </span>
      </div>

      <div
        className={cn(
          "mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4",
          compact && "hidden",
        )}
      >
        {reading ? (
          <>
            <Stat
              label="Altitude"
              value={formatAltitude(reading.altitudeFt, units)}
            />
            <Stat
              label="Above ground"
              value={
                reading.clearanceFt === null
                  ? "—"
                  : formatAltitude(reading.clearanceFt, units)
              }
              muted={reading.clearanceFt === null}
            />
            <Stat
              label="Ground"
              value={
                reading.terrainFt === null
                  ? "—"
                  : reading.terrainFt === 0
                    ? "Sea level"
                    : formatAltitude(reading.terrainFt, units)
              }
              muted={reading.terrainFt === null}
            />
            <Stat
              label={
                reading.distanceToDescentKm !== null
                  ? "To top of descent"
                  : "To landing"
              }
              value={
                reading.distanceToDescentKm !== null
                  ? `${formatKm(reading.distanceToDescentKm)} · ${formatMinutes(reading.minutesToDescent ?? 0)}`
                  : formatKm(reading.distanceToGoKm)
              }
            />
          </>
        ) : (
          <>
            <Stat
              label={profile.source === "model" ? "Cruise" : "Highest"}
              value={formatAltitude(profile.cruiseAltitudeFt, units)}
            />
            <Stat
              label="Top of climb"
              value={`${formatKm(toc.distanceKm)} in`}
            />
            <Stat
              label="Top of descent"
              value={`${formatKm(profile.distanceKm - tod.distanceKm)} out`}
            />
            <Stat
              label="Highest ground"
              value={
                profile.highestTerrain
                  ? profile.highestTerrain.terrainFt === 0
                    ? "Sea level"
                    : formatAltitude(profile.highestTerrain.terrainFt, units)
                  : (terrainLabel ?? "—")
              }
              muted={!profile.highestTerrain}
            />
          </>
        )}
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label={`Altitude profile from ${fromCode} to ${toCode}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((shown ?? 0) * 100)}
        aria-valuetext={
          reading ? describeReading(reading, units) : "No point selected"
        }
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKeyDown}
        className={cn(
          "focus-visible:ring-ring/50 relative cursor-crosshair touch-pan-y rounded-md outline-none select-none focus-visible:ring-2",
          compact ? "mt-2" : "mt-3",
        )}
        style={{ height }}
      >
        {axis.ticks.map((tick) => (
          <div
            key={tick.feet}
            className="pointer-events-none absolute inset-x-0 z-10"
            style={{ top: `${paths.y(tick.feet)}%` }}
          >
            <div className="border-foreground/10 border-t border-dashed" />
            <span className="text-muted-foreground bg-card/80 absolute top-0.5 left-0 rounded-sm px-0.5 font-mono text-[9px] tabular-nums">
              {tick.label}
            </span>
          </div>
        ))}

        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
        >
          <path
            d={paths.altitudeArea}
            className="fill-sky-500/10 dark:fill-sky-400/10"
          />
          {paths.terrainArea ? (
            <path
              d={paths.terrainArea}
              className="fill-stone-400/70 dark:fill-stone-500/60"
            />
          ) : null}
          {paths.terrainLine ? (
            <path
              d={paths.terrainLine}
              fill="none"
              vectorEffect="non-scaling-stroke"
              strokeWidth={1}
              className="stroke-stone-600/80 dark:stroke-stone-300/70"
            />
          ) : null}
          <line
            x1={0}
            x2={1000}
            y1={paths.seaLevel}
            y2={paths.seaLevel}
            vectorEffect="non-scaling-stroke"
            strokeWidth={1}
            className="stroke-sky-600/40"
          />
          <path
            d={paths.altitudeLine}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth={2}
            strokeLinejoin="round"
            className="stroke-sky-600 dark:stroke-sky-400"
          />
        </svg>

        {[
          { key: "TOC", point: toc, show: toc.progress > 0.005 },
          { key: "TOD", point: tod, show: tod.progress < 0.995 },
        ].map(({ key, point, show }) =>
          show ? (
            <div
              key={key}
              className="pointer-events-none absolute top-0 bottom-0"
              style={{ left: `${point.progress * 100}%` }}
            >
              <div
                className="border-foreground/30 absolute bottom-0 border-l border-dashed"
                style={{ top: `${paths.y(point.altitudeFt)}%` }}
              />
              <span
                className="bg-foreground text-background absolute -translate-x-1/2 -translate-y-[calc(100%+4px)] rounded px-1 py-px font-mono text-[9px] leading-tight font-semibold"
                style={{ top: `${paths.y(point.altitudeFt)}%` }}
                title={
                  key === "TOC"
                    ? `Top of climb, ${formatKm(point.distanceKm)} after takeoff`
                    : `Top of descent, ${formatKm(profile.distanceKm - point.distanceKm)} before landing`
                }
              >
                {key}
              </span>
            </div>
          ) : null,
        )}

        {reading && cursorLeft ? (
          <div
            className="pointer-events-none absolute top-0 bottom-0"
            style={{ left: cursorLeft }}
          >
            <div className="bg-foreground/50 absolute top-0 bottom-0 w-px -translate-x-1/2" />
            {reading.terrainFt !== null ? (
              <div
                className="absolute w-0.5 -translate-x-1/2 bg-emerald-500/70"
                style={{
                  top: `${paths.y(reading.altitudeFt)}%`,
                  bottom: `${100 - paths.y(Math.max(reading.terrainFt, axis.bottomFeet))}%`,
                }}
              />
            ) : null}
            <div
              className="border-card absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-sky-600 dark:bg-sky-400"
              style={{ top: `${paths.y(reading.altitudeFt)}%` }}
            />
            {reading.terrainFt !== null ? (
              <div
                className="border-card absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-stone-600 dark:bg-stone-300"
                style={{
                  top: `${paths.y(Math.max(reading.terrainFt, axis.bottomFeet))}%`,
                }}
              />
            ) : null}
          </div>
        ) : null}

        {terrainLabel ? (
          <span className="text-muted-foreground bg-card/80 absolute right-1 bottom-1 rounded px-1 text-[10px]">
            {terrainLabel}
          </span>
        ) : null}
      </div>

      <div className="text-muted-foreground mt-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums">
        <span>{fromCode}</span>
        <span className="hidden sm:inline">
          {!reading
            ? "Hover or drag the profile to follow the flight"
            : terrain === "open-meteo" && terrainStatus === "ready"
              ? "Altitude above sea level · ground elevation: Open-Meteo"
              : "Altitude above sea level"}
        </span>
        <span>{toCode}</span>
      </div>
    </div>
  );
}

export type FlightAltitudeProfileMarkersProps = {
  /** Departure airport: IATA code or [longitude, latitude] */
  from: AirportRef;
  /** Arrival airport: IATA code or [longitude, latitude] */
  to: AirportRef;
  /**
   * A profile from `onProfileChange` or `getFlightAltitudeProfile`, so the
   * map shows the same altitudes and ground as the strip. When omitted the
   * profile is modelled from the options below, without terrain.
   */
  profile?: FlightAltitudeProfileResult | null;
  /** Cruise altitude in feet (default: 37,000), when no profile is given */
  cruiseAltitudeFt?: number;
  /** Your own altitudes in feet, when no profile is given */
  altitudes?: readonly number[];
  /** Time in the air, in minutes, when no profile is given */
  durationMinutes?: number;
  /** Selected point from 0 to 1; shows an altitude tag there */
  progress?: number;
  /** Mark the top of climb (default: true) */
  showTopOfClimb?: boolean;
  /** Mark the top of descent (default: true) */
  showTopOfDescent?: boolean;
  /** Units for the altitude tag (default: "ft") */
  units?: AltitudeUnit;
};

function normalizeLongitude(longitude: number) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

/**
 * Map markers for the vertical profile: top of climb, top of descent, and an
 * altitude tag that follows `progress`. Pair it with FlightRoute's
 * `animate={{ progress }}` for the aircraft itself.
 */
function FlightAltitudeProfileMarkers({
  from,
  to,
  profile: givenProfile,
  cruiseAltitudeFt,
  altitudes,
  durationMinutes,
  progress,
  showTopOfClimb = true,
  showTopOfDescent = true,
  units = "ft",
}: FlightAltitudeProfileMarkersProps) {
  const modelled = useProfile(from, to, {
    cruiseAltitudeFt,
    altitudes,
    durationMinutes,
  });
  const profile = givenProfile ?? modelled;
  if (!profile) return null;

  const reading =
    progress === undefined ? null : getAltitudeProfileAt(profile, progress);
  const points = [
    { key: "TOC", point: profile.topOfClimb, show: showTopOfClimb },
    { key: "TOD", point: profile.topOfDescent, show: showTopOfDescent },
  ];

  return (
    <>
      {points.map(({ key, point, show }) =>
        show && point.progress > 0.005 && point.progress < 0.995 ? (
          <MapMarker
            key={key}
            longitude={normalizeLongitude(point.coordinates[0])}
            latitude={point.coordinates[1]}
          >
            <MarkerContent className="cursor-default">
              <span
                title={
                  key === "TOC"
                    ? `Top of climb: ${formatAltitude(point.altitudeFt, units)}, ${formatKm(point.distanceKm)} after takeoff`
                    : `Top of descent: ${formatKm(profile.distanceKm - point.distanceKm)} before landing`
                }
                className="flex flex-col items-center"
              >
                <span className="rounded bg-slate-900 px-1 py-px font-mono text-[9px] leading-tight font-semibold text-white shadow-sm dark:bg-white dark:text-slate-900">
                  {key}
                </span>
                <span className="mt-0.5 size-2 rounded-full border-2 border-white bg-slate-900 shadow-sm dark:border-slate-900 dark:bg-white" />
              </span>
            </MarkerContent>
          </MapMarker>
        ) : null,
      )}
      {reading ? (
        <MapMarker
          longitude={normalizeLongitude(reading.coordinates[0])}
          latitude={reading.coordinates[1]}
          anchor="bottom"
          offset={[0, -16]}
        >
          <MarkerContent className="pointer-events-none">
            <span className="block rounded-md border border-black/10 bg-white/95 px-1.5 py-0.5 text-center font-mono text-[10px] leading-tight whitespace-nowrap text-slate-800 tabular-nums shadow-sm dark:border-white/15 dark:bg-slate-900/95 dark:text-slate-100">
              <span className="font-semibold">
                {formatAltitude(reading.altitudeFt, units)}
              </span>
              {reading.clearanceFt !== null ? (
                <span className="block text-[9px] text-slate-500 dark:text-slate-400">
                  {formatAltitude(reading.clearanceFt, units)} AGL
                </span>
              ) : null}
            </span>
          </MarkerContent>
        </MapMarker>
      ) : null}
    </>
  );
}

export { FlightAltitudeProfile, FlightAltitudeProfileMarkers };
