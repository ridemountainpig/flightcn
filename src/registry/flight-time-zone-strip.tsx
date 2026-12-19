"use client";

import * as MapLibreGL from "maplibre-gl";
import { useEffect, useId, useMemo } from "react";

import { MapMarker, MarkerContent, useMap } from "@/components/ui/map";
import { cn } from "@/lib/utils";

import type { AirportRef } from "./flight-airports";
import {
  DATE_LINE_UNWRAPPED,
  describeTimeDifference,
  formatDuration,
  formatUtcOffset,
  getFlightTimeline,
  getRouteTimeZoneCrossings,
  type FlightLocalTime,
  type FlightTimeInput,
  type FlightTimeline,
  type TimeZoneCrossing,
} from "./flight-time-zones";

const DATE_LINE_COLOR = "#d97706";

function formatSignedHours(hours: number) {
  if (hours === 0) return "\u00b10";
  return `${hours > 0 ? "+" : "\u2212"}${Math.abs(hours)}`;
}

function formatDayChange(days: number) {
  if (days === 0) return null;
  return `${days > 0 ? "+" : "\u2212"}${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`;
}

function useSafeTimeline(
  from: AirportRef,
  to: AirportRef,
  departure: FlightTimeInput,
  durationMinutes: number | undefined,
  fromTimeZone: string | undefined,
  toTimeZone: string | undefined,
) {
  const fromKey = typeof from === "string" ? from : from.join(",");
  const toKey = typeof to === "string" ? to : to.join(",");
  const departureKey =
    departure instanceof Date ? departure.getTime() : departure;
  return useMemo(() => {
    try {
      return getFlightTimeline(from, to, {
        departure: departureKey,
        durationMinutes,
        fromTimeZone,
        toTimeZone,
      });
    } catch (error) {
      console.warn(error);
      return null;
    }
    // Keys stand in for array and Date props so new identities don't recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, toKey, departureKey, durationMinutes, fromTimeZone, toTimeZone]);
}

export type FlightTimeZoneStripProps = {
  /** Departure airport: IATA code or [longitude, latitude] */
  from: AirportRef;
  /** Arrival airport: IATA code or [longitude, latitude] */
  to: AirportRef;
  /**
   * Departure time. A Date, Unix milliseconds or an ISO string with an
   * offset is an exact moment; "2026-12-17T23:40" without an offset is read
   * as local time at the departure airport.
   */
  departure: FlightTimeInput;
  /** Time in the air, in minutes. Estimated from distance when omitted. */
  durationMinutes?: number;
  /** IANA time zone of the departure airport, for coordinates or overrides */
  fromTimeZone?: string;
  /** IANA time zone of the arrival airport, for coordinates or overrides */
  toTimeZone?: string;
  /** Flight progress from 0 to 1; shows the aircraft and both local clocks */
  progress?: number;
  /** Show jet lag tips under the strip (default: true) */
  showTips?: boolean;
  /** Label each time zone boundary on the strip (default: true) */
  showZoneLabels?: boolean;
  /** Locale for dates and weekdays (default: "en-US") */
  locale?: string;
  /** Use a 12-hour clock (default: false) */
  hour12?: boolean;
  /** Additional CSS classes for the card */
  className?: string;
  /** Called with the computed timeline whenever it changes */
  onTimelineChange?: (timeline: FlightTimeline) => void;
};

type ClockFormatters = {
  clock: Intl.DateTimeFormat;
  date: Intl.DateTimeFormat;
};

function createClockFormatters(
  timeZone: string,
  locale: string,
  hour12: boolean,
): ClockFormatters {
  return {
    clock: new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      // hourCycle avoids "24:05" that some engines print for hour12: false.
      ...(hour12 ? { hour12: true } : { hourCycle: "h23" as const }),
    }),
    date: new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
      month: "short",
      day: "numeric",
    }),
  };
}

function Endpoint({
  code,
  label,
  local,
  formatters,
  align,
  dayChange,
}: {
  code: string;
  label: string;
  local: FlightLocalTime;
  formatters: ClockFormatters;
  align: "start" | "end";
  dayChange?: string | null;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col",
        align === "end" ? "items-end text-right" : "items-start",
      )}
    >
      <span className="text-muted-foreground truncate font-mono text-[11px] tracking-wide uppercase">
        {code} · {label}
      </span>
      <span className="mt-0.5 flex items-start gap-1 text-2xl leading-none font-semibold tabular-nums sm:text-3xl">
        {formatters.clock.format(local.time)}
        {dayChange ? (
          <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[10px] leading-none font-medium text-amber-700 dark:text-amber-400">
            {dayChange}
          </span>
        ) : null}
      </span>
      <span className="text-muted-foreground mt-1 text-xs">
        {formatters.date.format(local.time)} · {local.offsetLabel}
      </span>
    </div>
  );
}

function CrossingTick({
  crossing,
  showLabel,
  dense,
  index,
}: {
  crossing: TimeZoneCrossing;
  showLabel: boolean;
  dense: boolean;
  index: number;
}) {
  const left = `${crossing.progress * 100}%`;
  if (crossing.kind === "date-line") {
    return (
      <div
        className="absolute top-0 bottom-0 -translate-x-1/2"
        style={{ left }}
      >
        <div
          className="absolute top-3 bottom-3 left-1/2 w-0.5 -translate-x-1/2 rounded-full"
          style={{ backgroundColor: DATE_LINE_COLOR }}
        />
        <span
          className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-full rounded px-1 py-px text-[10px] leading-tight font-medium whitespace-nowrap text-white"
          style={{ backgroundColor: DATE_LINE_COLOR }}
        >
          Date line {formatDayChange(crossing.dateChange)}
        </span>
      </div>
    );
  }
  return (
    <div className="absolute top-0 bottom-0 -translate-x-1/2" style={{ left }}>
      <div className="bg-foreground/35 absolute top-[18px] left-1/2 h-3 w-px -translate-x-1/2" />
      {showLabel ? (
        <span
          className={cn(
            "text-muted-foreground absolute top-[34px] left-1/2 -translate-x-1/2 font-mono text-[10px] tabular-nums",
            // On narrow screens keep every other label when the strip is busy.
            dense && index % 2 === 1 && "hidden sm:inline",
          )}
        >
          {formatSignedHours(crossing.toOffsetHours)}
        </span>
      ) : null}
    </div>
  );
}

function PlaneGlyph() {
  return (
    <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24">
      <path
        d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"
        fill="currentColor"
        transform="rotate(90 12 12)"
      />
    </svg>
  );
}

/**
 * A strip that answers the passenger's clock questions for one flight:
 * local departure and arrival times, the time difference, every time zone
 * and the date line along the route, when to sleep, and jet lag tips.
 * Plain HTML, so it can sit beside a map or anywhere else.
 */
function FlightTimeZoneStrip({
  from,
  to,
  departure,
  durationMinutes,
  fromTimeZone,
  toTimeZone,
  progress,
  showTips = true,
  showZoneLabels = true,
  locale = "en-US",
  hour12 = false,
  className,
  onTimelineChange,
}: FlightTimeZoneStripProps) {
  const timeline = useSafeTimeline(
    from,
    to,
    departure,
    durationMinutes,
    fromTimeZone,
    toTimeZone,
  );
  const fromZone = timeline?.departure.timeZone;
  const toZone = timeline?.arrival.timeZone;
  const formatters = useMemo(
    () =>
      fromZone && toZone
        ? {
            from: createClockFormatters(fromZone, locale, hour12),
            to: createClockFormatters(toZone, locale, hour12),
          }
        : null,
    [fromZone, toZone, locale, hour12],
  );

  useEffect(() => {
    if (timeline) onTimelineChange?.(timeline);
    // Notify only when the timeline itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeline]);

  if (!timeline || !formatters) return null;

  const fromCode = typeof from === "string" ? from.toUpperCase() : "ORIG";
  const toCode = typeof to === "string" ? to.toUpperCase() : "DEST";
  const zoneCrossings = timeline.crossings.filter(
    (crossing) => crossing.kind === "zone",
  );
  const dense = zoneCrossings.length > 5;
  const clampedProgress =
    progress === undefined ? undefined : Math.min(1, Math.max(0, progress));
  const now =
    clampedProgress === undefined
      ? null
      : timeline.departure.time.getTime() +
        clampedProgress * timeline.durationMinutes * 60_000;
  const sleep = timeline.sleepWindow;
  const shiftHours = Math.abs(timeline.bodyClockShiftMinutes) / 60;

  const crossingSummary = [
    zoneCrossings.length > 0
      ? `crosses ${zoneCrossings.length} time zone${zoneCrossings.length === 1 ? "" : "s"}`
      : null,
    timeline.crossesDateLine ? "the date line" : null,
  ]
    .filter(Boolean)
    .join(" and ");

  return (
    <div
      className={cn(
        "border-border bg-card text-card-foreground w-full min-w-0 rounded-xl border p-3.5 shadow-sm sm:p-4",
        className,
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 sm:gap-4">
        <Endpoint
          code={fromCode}
          label={timeline.fromLabel}
          local={timeline.departure}
          formatters={formatters.from}
          align="start"
        />
        <div className="flex flex-col items-center pb-5 text-center">
          <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
            {formatDuration(timeline.durationMinutes)}
          </span>
          <span className="mt-0.5 text-sm font-semibold whitespace-nowrap tabular-nums">
            {timeline.timeDifferenceMinutes === 0
              ? "\u00b10h"
              : `${timeline.timeDifferenceMinutes > 0 ? "+" : "\u2212"}${formatDuration(timeline.timeDifferenceMinutes).replace(/ 00m$/, "")}`}
          </span>
        </div>
        <Endpoint
          code={toCode}
          label={timeline.toLabel}
          local={timeline.arrival}
          formatters={formatters.to}
          align="end"
          dayChange={formatDayChange(timeline.calendarDayChange)}
        />
      </div>

      <div
        className={cn(
          "relative mx-1 h-[54px]",
          timeline.crossesDateLine ? "mt-7" : "mt-3",
        )}
        role="img"
        aria-label={`${describeTimeDifference(timeline)}. The flight ${crossingSummary || "stays in one time zone"}.`}
      >
        <div className="bg-foreground/15 absolute top-[23px] right-0 left-0 h-0.5 rounded-full" />
        {sleep ? (
          <div
            className="absolute top-[19px] h-2.5 rounded-full bg-indigo-500/25 dark:bg-indigo-400/30"
            style={{
              left: `${(sleep.startMinutes / timeline.durationMinutes) * 100}%`,
              width: `${((sleep.endMinutes - sleep.startMinutes) / timeline.durationMinutes) * 100}%`,
            }}
            title={`Night at the destination: ${sleep.startClock}–${sleep.endClock}`}
          />
        ) : null}
        <div className="border-card bg-foreground absolute top-[19px] left-0 size-2.5 -translate-x-1/2 rounded-full border-2" />
        <div className="border-card bg-foreground absolute top-[19px] right-0 size-2.5 translate-x-1/2 rounded-full border-2" />
        {timeline.crossings.map((crossing) => (
          <CrossingTick
            key={`${crossing.kind}-${crossing.progress}`}
            crossing={crossing}
            showLabel={showZoneLabels}
            dense={dense}
            index={zoneCrossings.indexOf(crossing)}
          />
        ))}
        {clampedProgress !== undefined ? (
          <div
            className="text-foreground absolute top-[16px] -translate-x-1/2"
            style={{ left: `${clampedProgress * 100}%` }}
          >
            <span className="bg-card flex size-4 items-center justify-center rounded-full">
              <PlaneGlyph />
            </span>
          </div>
        ) : null}
      </div>

      <div className="text-muted-foreground mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <span>
          {describeTimeDifference(timeline)}
          {crossingSummary ? ` · ${crossingSummary}` : ""}
        </span>
        {sleep ? (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-4 rounded-full bg-indigo-500/25 dark:bg-indigo-400/30" />
            Night in {timeline.toLabel}
          </span>
        ) : null}
      </div>

      {now !== null ? (
        <div className="bg-muted/60 mt-2 flex flex-wrap gap-x-4 gap-y-1 rounded-lg px-2.5 py-1.5 font-mono text-[11px] tabular-nums">
          <span>
            {formatDuration((clampedProgress ?? 0) * timeline.durationMinutes)}{" "}
            in the air
          </span>
          <span>
            {formatters.from.clock.format(now)}{" "}
            <span className="text-muted-foreground">
              in {timeline.fromLabel}
            </span>
          </span>
          <span>
            {formatters.to.clock.format(now)}{" "}
            <span className="text-muted-foreground">in {timeline.toLabel}</span>
          </span>
        </div>
      ) : null}

      {showTips && timeline.tips.length > 0 ? (
        <div className="border-border mt-3 border-t pt-3">
          <p className="text-xs font-semibold">
            Jet lag
            {shiftHours >= 3 ? (
              <span className="text-muted-foreground font-normal">
                {" "}
                · body clock{" "}
                {formatDuration(timeline.bodyClockShiftMinutes).replace(
                  / 00m$/,
                  "",
                )}{" "}
                {timeline.shiftDirection === "east" ? "earlier" : "later"} ·
                about {timeline.adjustmentDays} day
                {timeline.adjustmentDays === 1 ? "" : "s"} to adjust
              </span>
            ) : null}
          </p>
          <ul className="mt-2 grid gap-x-5 gap-y-1.5 text-xs leading-relaxed sm:grid-cols-2">
            {timeline.tips
              .filter((tip) => tip.id !== "recovery")
              .map((tip) => (
                <li key={tip.id}>
                  <span className="font-medium">{tip.title}. </span>
                  <span className="text-muted-foreground">{tip.text}</span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export type FlightTimeZoneCrossingsProps = {
  /** Departure airport: IATA code or [longitude, latitude] */
  from: AirportRef;
  /** Arrival airport: IATA code or [longitude, latitude] */
  to: AirportRef;
  /** Optional unique identifier for the date line layer */
  id?: string;
  /** Time in the air, used for the minutes shown in marker titles */
  durationMinutes?: number;
  /** Draw the International Date Line across the map (default: true) */
  showDateLine?: boolean;
  /** Mark each time zone boundary the route crosses (default: true) */
  showZones?: boolean;
  /** Date line color (default: "#d97706") */
  dateLineColor?: string;
};

/**
 * Map layer for a route's clock changes: a marker wherever the great circle
 * crosses a time zone boundary, and the International Date Line with the
 * point where the route meets it.
 */
function FlightTimeZoneCrossings({
  from,
  to,
  id: propId,
  durationMinutes,
  showDateLine = true,
  showZones = true,
  dateLineColor = DATE_LINE_COLOR,
}: FlightTimeZoneCrossingsProps) {
  const { map, isLoaded } = useMap();
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `time-zone-date-line-${id}`;
  const layerId = `time-zone-date-line-layer-${id}`;
  const fromKey = typeof from === "string" ? from : from.join(",");
  const toKey = typeof to === "string" ? to : to.join(",");

  const crossings = useMemo(() => {
    try {
      return getRouteTimeZoneCrossings(from, to, durationMinutes);
    } catch (error) {
      console.warn(error);
      return [];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, toKey, durationMinutes]);

  useEffect(() => {
    if (!map || !isLoaded || !showDateLine) return;
    map.addSource(sourceId, {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: DATE_LINE_UNWRAPPED },
      },
    });
    map.addLayer({
      id: layerId,
      source: sourceId,
      type: "line",
      layout: { "line-join": "round" },
      paint: {
        "line-color": dateLineColor,
        "line-width": 1.5,
        "line-opacity": 0.8,
        "line-dasharray": [3, 2],
      },
    } satisfies MapLibreGL.AddLayerObject);
    return () => {
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        // The map or its style may already be disposed.
      }
    };
    // Color updates go through setPaintProperty below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, isLoaded, showDateLine, sourceId, layerId]);

  useEffect(() => {
    if (!map || !isLoaded || !map.getLayer(layerId)) return;
    map.setPaintProperty(layerId, "line-color", dateLineColor);
  }, [map, isLoaded, layerId, dateLineColor]);

  return (
    <>
      {crossings.map((crossing) => {
        if (crossing.kind === "zone" && !showZones) return null;
        const minutes = Math.round(crossing.minutesAfterDeparture);
        const title =
          crossing.kind === "date-line"
            ? `Date line, ${formatDuration(minutes)} after takeoff: the date changes by ${crossing.dateChange > 0 ? "+1" : "\u22121"} day`
            : `${formatUtcOffset(crossing.fromOffsetHours * 60)} \u2192 ${formatUtcOffset(crossing.toOffsetHours * 60)}, ${formatDuration(minutes)} after takeoff`;
        return (
          <MapMarker
            key={`${crossing.kind}-${crossing.progress}`}
            longitude={crossing.coordinates[0]}
            latitude={crossing.coordinates[1]}
          >
            <MarkerContent className="cursor-default">
              {crossing.kind === "date-line" ? (
                <span
                  title={title}
                  className="block -translate-y-3 rounded px-1.5 py-0.5 text-[10px] leading-tight font-semibold whitespace-nowrap text-white shadow-sm"
                  style={{ backgroundColor: dateLineColor }}
                >
                  Date line {formatDayChange(crossing.dateChange)}
                </span>
              ) : (
                <span
                  title={title}
                  className="block rounded-full border border-black/10 bg-white/90 px-1 font-mono text-[9px] leading-[14px] text-slate-700 tabular-nums shadow-sm dark:border-white/15 dark:bg-slate-900/90 dark:text-slate-200"
                >
                  {formatSignedHours(crossing.toOffsetHours)}
                </span>
              )}
            </MarkerContent>
          </MapMarker>
        );
      })}
    </>
  );
}

export { FlightTimeZoneStrip, FlightTimeZoneCrossings };
