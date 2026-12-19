"use client";

import { useEffect, useId, useMemo, useRef } from "react";

import { MapMarker, MarkerContent, MarkerLabel } from "@/components/ui/map";
import { cn } from "@/lib/utils";

import type { AirportRef } from "./flight-airports";
import { haversineKm, type SunTime } from "./flight-sun";
import {
  coordinatesToGeometry,
  makeArcCoordinates,
  resolveRef,
  useGeoJsonOverlay,
  type GeoJsonCollection,
  type GeoJsonFeature,
  type OverlayLayer,
} from "./flight-visualizations";
import {
  formatWindowViewTime,
  getWindowViewGuide,
  type WindowSide,
  type WindowViewEvent,
  type WindowViewGuideOptions,
  type WindowViewGuideResult,
  type WindowViewSide,
} from "./flight-window-view";

type Coordinates = [number, number];

/** Average block speed used when no duration is given, as in the route tooltip */
const DEFAULT_SPEED_KMH = 850;

const KIND_COLORS = {
  sun: "#f59e0b",
  landmark: "#0f766e",
  aurora: "#16a34a",
} as const;

function eventColor(event: WindowViewEvent) {
  if (event.kind === "landmark") return KIND_COLORS.landmark;
  if (event.kind === "aurora") return KIND_COLORS.aurora;
  return KIND_COLORS.sun;
}

export function windowViewEventTitle(event: WindowViewEvent) {
  if (event.kind === "landmark") return event.landmark.name;
  if (event.kind === "aurora") return "Aurora possible";
  return event.kind === "sunrise" ? "Sunrise" : "Sunset";
}

function sideLetter(side: WindowViewSide) {
  if (side === "both") return "L·R";
  return side === "left" ? "L" : "R";
}

export type RouteWindowViewOptions = Omit<
  WindowViewGuideOptions,
  "durationMinutes"
> & {
  /** Time in the air, in minutes (default: distance at `speedKmh`) */
  durationMinutes?: number;
  /** Average speed used to estimate the duration, in km/h (default: 850) */
  speedKmh?: number;
  /** Points sampled along the great circle (default: 256) */
  npoints?: number;
};

/**
 * What each side of the aircraft sees on a great-circle flight between two
 * airports: sunrise and sunset, landmarks in daylight and aurora stretches,
 * with a recommended window side.
 */
export function getRouteWindowView(
  from: AirportRef,
  to: AirportRef,
  {
    npoints = 256,
    durationMinutes,
    speedKmh = DEFAULT_SPEED_KMH,
    ...options
  }: RouteWindowViewOptions,
): WindowViewGuideResult | null {
  const fromCoords = resolveRef(from);
  const toCoords = resolveRef(to);
  if (!fromCoords || !toCoords) return null;
  const minutes =
    durationMinutes ??
    Math.round((haversineKm(fromCoords, toCoords) / speedKmh) * 60);
  return getWindowViewGuide(makeArcCoordinates(fromCoords, toCoords, npoints), {
    ...options,
    durationMinutes: minutes,
  });
}

function EventGlyph({
  event,
  size = 22,
}: {
  event: WindowViewEvent;
  size?: number;
}) {
  const color = eventColor(event);
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      <circle
        cx="12"
        cy="12"
        r="11"
        fill="#fff"
        stroke={color}
        strokeWidth="1.5"
      />
      {event.kind === "landmark" ? (
        <path d="M5.5 16.5 10 9l2.4 3.6L14 10.5l4.5 6Z" fill={color} />
      ) : event.kind === "aurora" ? (
        <path
          d="M5 15c2-4 3.5-4 5 0s3 4 5 0 3-4 4-2M5 11c2-4 3.5-4 5 0s3 4 5 0 3-4 4-2"
          fill="none"
          stroke={color}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path d="M7 15a5 5 0 0 1 10 0Z" fill={color} />
          <line
            x1="5"
            y1="15.5"
            x2="19"
            y2="15.5"
            stroke="#0f172a"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d={
              event.kind === "sunrise"
                ? "M12 5v3.5M10.3 6.7 12 5l1.7 1.7"
                : "M12 5v3.5M10.3 6.8 12 8.5l1.7-1.7"
            }
            fill="none"
            stroke="#0f172a"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

function SideBadge({
  side,
  className,
}: {
  side: WindowViewSide;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded px-1 font-mono text-[9px] leading-4 font-semibold",
        side === "left" && "bg-sky-100 text-sky-800",
        side === "right" && "bg-rose-100 text-rose-800",
        side === "both" && "bg-slate-100 text-slate-700",
        className,
      )}
    >
      {sideLetter(side)}
    </span>
  );
}

function eventDetail(event: WindowViewEvent) {
  if (event.kind === "landmark") {
    return event.distanceKm === 0
      ? "Right below"
      : `${event.distanceKm} km away`;
  }
  if (event.kind === "aurora") {
    return `Until ${formatWindowViewTime(event.endMinutesAfterDeparture)} · dark sky, ${Math.round(event.peakGeomagneticLatitude)}° geomagnetic`;
  }
  return event.time.toISOString().slice(11, 16) + " UTC";
}

export type WindowViewTimelineProps = {
  /** The guide to show, from `getRouteWindowView` or `onGuideChange` */
  guide: WindowViewGuideResult;
  /** Current flight progress from 0 to 1, drawn as a cursor */
  progress?: number;
  /** Hide the event list and show only the summary and track */
  compact?: boolean;
  /** Seat letters to show (default: A on the left, K on the right) */
  seatLetters?: { left: string; right: string };
  /** Called when an event in the list or on the track is clicked */
  onSelectEvent?: (event: WindowViewEvent) => void;
  className?: string;
};

/**
 * Timeline and seat recommendation for a window view guide. Left-window
 * events sit above the track and right-window events below it, as they would
 * on a flight moving left to right.
 */
export function WindowViewTimeline({
  guide,
  progress,
  compact = false,
  seatLetters = { left: "A", right: "K" },
  onSelectEvent,
  className,
}: WindowViewTimelineProps) {
  const { events, recommendedSide, left, right, durationMinutes } = guide;
  const total = Math.max(1, left.score + right.score);

  const headline = recommendedSide
    ? `Sit on the ${recommendedSide} · seat ${seatLetters[recommendedSide]}`
    : events.length === 0
      ? "Nothing in particular to see"
      : "Either side works";

  const placed = (side: WindowSide) =>
    events.filter((event) => event.side === side || event.side === "both");

  return (
    <div
      className={cn(
        "rounded-xl border border-black/10 bg-white/95 px-3 py-2.5 text-slate-900 shadow-sm backdrop-blur",
        className,
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">{headline}</p>
        <p className="shrink-0 font-mono text-[10px] text-slate-500">
          {formatWindowViewTime(durationMinutes)}
        </p>
      </div>

      <div
        className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-slate-100"
        aria-label={`Left side score ${left.score}, right side score ${right.score}`}
        role="img"
      >
        <span
          className="bg-sky-500"
          style={{ width: `${(left.score / total) * 100}%` }}
        />
        <span
          className="ml-auto bg-rose-500"
          style={{ width: `${(right.score / total) * 100}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
        <span>
          Left ({seatLetters.left}) · {left.count}
        </span>
        <span>
          {right.count} · Right ({seatLetters.right})
        </span>
      </div>

      {/* Track: departure on the left, arrival on the right. */}
      <div className="relative mt-3 h-12" aria-hidden="true">
        <span className="absolute top-0 left-0 font-mono text-[9px] text-sky-700">
          L
        </span>
        <span className="absolute bottom-0 left-0 font-mono text-[9px] text-rose-700">
          R
        </span>
        <div className="absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-slate-300" />
        <div className="absolute inset-x-3 top-0 bottom-0">
          {events
            .filter((event) => event.kind === "aurora")
            .map((event) =>
              event.kind === "aurora" ? (
                <span
                  key={`band-${event.id}`}
                  className={cn(
                    "absolute h-1.5 rounded-full bg-green-500/50",
                    event.side === "left"
                      ? "top-[calc(50%-8px)]"
                      : "top-[calc(50%+2px)]",
                  )}
                  style={{
                    left: `${event.progress * 100}%`,
                    width: `${Math.max(0.8, (event.endProgress - event.progress) * 100)}%`,
                  }}
                />
              ) : null,
            )}
          {(["left", "right"] as const).map((side) =>
            placed(side).map((event) => (
              <button
                key={`${side}-${event.id}`}
                type="button"
                tabIndex={-1}
                onClick={() => onSelectEvent?.(event)}
                className={cn(
                  "absolute size-2.5 -translate-x-1/2 rounded-full border border-white shadow-sm",
                  side === "left" ? "top-0.5" : "bottom-0.5",
                )}
                style={{
                  left: `${event.progress * 100}%`,
                  background: eventColor(event),
                }}
                title={`${windowViewEventTitle(event)} · ${formatWindowViewTime(event.minutesAfterDeparture)}`}
              />
            )),
          )}
          {progress !== undefined && (
            <span
              className="absolute top-1 bottom-1 w-0.5 -translate-x-1/2 rounded bg-slate-950"
              style={{ left: `${Math.max(0, Math.min(1, progress)) * 100}%` }}
            />
          )}
        </div>
      </div>

      {!compact && events.length > 0 && (
        <ol className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1">
          {events.map((event) => {
            const passed =
              progress !== undefined &&
              (event.kind === "aurora" ? event.endProgress : event.progress) <
                progress;
            return (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent?.(event)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left text-[11px] hover:bg-slate-50",
                    passed && "opacity-45",
                  )}
                >
                  <span className="w-12 shrink-0 font-mono text-slate-500">
                    {formatWindowViewTime(event.minutesAfterDeparture)}
                  </span>
                  <SideBadge side={event.side} />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">
                      {windowViewEventTitle(event)}
                    </span>{" "}
                    <span className="text-slate-500">{eventDetail(event)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export type WindowViewGuideProps = Omit<RouteWindowViewOptions, "departure"> & {
  /** Origin airport: IATA code or [longitude, latitude] */
  from: AirportRef;
  /** Destination airport: IATA code or [longitude, latitude] */
  to: AirportRef;
  /** Departure time: a Date, ISO string, or Unix milliseconds */
  departure: SunTime;
  /** Optional unique identifier for the map layers */
  id?: string;
  /** Current flight progress from 0 to 1, shown on the timeline */
  progress?: number;
  /** Mark each event on the map at the aircraft's position (default: true) */
  showMarkers?: boolean;
  /** Label markers with the event, time and side (default: true) */
  showLabels?: boolean;
  /**
   * Draw a dashed line from the aircraft to each landmark and highlight the
   * aurora stretches on the route (default: true)
   */
  showSightLines?: boolean;
  /**
   * Where to place the timeline panel inside the map, or false to hide it
   * and render `WindowViewTimeline` yourself (default: "bottom-left")
   */
  panel?: "top-left" | "top-right" | "bottom-left" | "bottom-right" | false;
  /** Hide the event list in the panel (default: false) */
  compactPanel?: boolean;
  /** Additional CSS classes for the panel */
  panelClassName?: string;
  /** Called with the computed guide whenever it changes */
  onGuideChange?: (guide: WindowViewGuideResult | null) => void;
};

const PANEL_POSITIONS = {
  "top-left": "top-3 left-3",
  "top-right": "top-3 right-3",
  "bottom-left": "bottom-3 left-3",
  "bottom-right": "bottom-3 right-3",
} as const;

/**
 * Window-seat guide for a timed flight: marks sunrise, sunset, landmarks and
 * aurora stretches on the route, says which window to look out of, and
 * recommends a side. Pair it with a `FlightRoute` for the line itself.
 */
export function WindowViewGuide({
  from,
  to,
  departure,
  durationMinutes,
  speedKmh,
  npoints,
  horizon,
  landmarks,
  maxLandmarkDistanceKm,
  landmarkMinSunElevation,
  aurora,
  auroraLatitude,
  auroraMaxSunElevation,
  seatLetters,
  id: propId,
  progress,
  showMarkers = true,
  showLabels = true,
  showSightLines = true,
  panel = "bottom-left",
  compactPanel = false,
  panelClassName,
  onGuideChange,
}: WindowViewGuideProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const sourceId = `window-view-source-${id}`;
  const auroraLayerId = `window-view-aurora-${id}`;
  const sightLayerId = `window-view-sight-${id}`;
  const landmarkLayerId = `window-view-landmark-${id}`;

  const departureValue =
    departure instanceof Date ? departure.getTime() : departure;
  const fromKey = typeof from === "string" ? from : from.join(",");
  const toKey = typeof to === "string" ? to : to.join(",");
  const seatKey = seatLetters ? `${seatLetters.left}|${seatLetters.right}` : "";

  const guide = useMemo(() => {
    try {
      return getRouteWindowView(from, to, {
        departure: departureValue,
        durationMinutes,
        speedKmh,
        npoints,
        horizon,
        landmarks,
        maxLandmarkDistanceKm,
        landmarkMinSunElevation,
        aurora,
        auroraLatitude,
        auroraMaxSunElevation,
        seatLetters,
      });
    } catch (error) {
      console.warn(error);
      return null;
    }
    // `from`, `to` and `seatLetters` are keyed so inline arrays don't recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    fromKey,
    toKey,
    seatKey,
    departureValue,
    durationMinutes,
    speedKmh,
    npoints,
    horizon,
    landmarks,
    maxLandmarkDistanceKm,
    landmarkMinSunElevation,
    aurora,
    auroraLatitude,
    auroraMaxSunElevation,
  ]);

  const onGuideChangeRef = useRef(onGuideChange);
  useEffect(() => {
    onGuideChangeRef.current = onGuideChange;
  });
  useEffect(() => {
    onGuideChangeRef.current?.(guide);
  }, [guide]);

  const data = useMemo<GeoJsonCollection>(() => {
    const features: GeoJsonFeature[] = [];
    if (guide && showSightLines) {
      for (const event of guide.events) {
        if (event.kind === "aurora") {
          features.push({
            type: "Feature",
            properties: { kind: "aurora" },
            geometry: coordinatesToGeometry(event.path),
          });
        } else if (event.kind === "landmark") {
          const target = event.landmark.coordinates;
          let longitude = target[0];
          while (longitude - event.coordinates[0] > 180) longitude -= 360;
          while (longitude - event.coordinates[0] < -180) longitude += 360;
          const unwrapped: Coordinates = [longitude, target[1]];
          if (event.distanceKm > 0) {
            features.push({
              type: "Feature",
              properties: { kind: "sight" },
              geometry: coordinatesToGeometry([event.coordinates, unwrapped]),
            });
          }
          features.push({
            type: "Feature",
            properties: { kind: "landmark", name: event.landmark.name },
            geometry: { type: "Point", coordinates: target },
          });
        }
      }
    }
    return { type: "FeatureCollection", features };
  }, [guide, showSightLines]);

  const layers = useMemo<OverlayLayer[]>(
    () => [
      {
        id: auroraLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "aurora"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": KIND_COLORS.aurora,
          "line-width": 9,
          "line-blur": 4,
          "line-opacity": 0.55,
        },
      },
      {
        id: sightLayerId,
        source: sourceId,
        type: "line",
        filter: ["==", ["get", "kind"], "sight"],
        paint: {
          "line-color": KIND_COLORS.landmark,
          "line-width": 1.25,
          "line-dasharray": [2, 2],
        },
      },
      {
        id: landmarkLayerId,
        source: sourceId,
        type: "circle",
        filter: ["==", ["get", "kind"], "landmark"],
        paint: {
          "circle-radius": 3.5,
          "circle-color": KIND_COLORS.landmark,
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 1.5,
        },
      },
    ],
    [auroraLayerId, landmarkLayerId, sightLayerId, sourceId],
  );
  useGeoJsonOverlay(sourceId, data, layers);

  if (!guide) return null;

  return (
    <>
      {showMarkers &&
        guide.events.map((event) => (
          <MapMarker
            key={event.id}
            longitude={event.coordinates[0]}
            latitude={event.coordinates[1]}
          >
            <MarkerContent className="cursor-default">
              <EventGlyph event={event} />
              {showLabels && (
                <MarkerLabel
                  position="bottom"
                  className="flex items-center gap-1 rounded-sm bg-white/90 px-1.5 py-0.5 text-slate-900 shadow-sm"
                >
                  {windowViewEventTitle(event)} ·{" "}
                  {formatWindowViewTime(event.minutesAfterDeparture)}
                  {event.kind === "aurora" &&
                    `–${formatWindowViewTime(event.endMinutesAfterDeparture)}`}
                  <SideBadge side={event.side} />
                </MarkerLabel>
              )}
            </MarkerContent>
          </MapMarker>
        ))}
      {panel && (
        <WindowViewTimeline
          guide={guide}
          progress={progress}
          compact={compactPanel}
          seatLetters={seatLetters}
          className={cn(
            "absolute z-10 w-[calc(100%-1.5rem)] max-w-[340px]",
            PANEL_POSITIONS[panel],
            panelClassName,
          )}
        />
      )}
    </>
  );
}
