"use client";

import { useId, useMemo } from "react";

import {
  coordinatesToGeometry,
  makeArcCoordinates,
  resolveRef,
  useGeoJsonOverlay,
  type GeoJsonCollection,
  type OverlayLayer,
} from "@/registry/flight-visualizations";
import type { FlightRouteData } from "@/registry/flight";

type Pair = Pick<FlightRouteData, "from" | "to">;

/**
 * A whole network in one map source: the glow, the lines and the airports.
 * The camera moves on every scroll here, and one source per route would have
 * each of them cut new tiles on the way.
 */
export function RouteLines({
  routes,
  color,
  glow,
  width,
  airportColor,
  airportRing,
  shown,
}: {
  routes: readonly Pair[];
  color: string;
  /** Opacity of the wide, faint line under each route. */
  glow: number;
  width: number;
  /** Leave the colours out to draw no airports. */
  airportColor?: string;
  airportRing?: string;
  shown: boolean;
}) {
  const id = useId();
  const data = useMemo<GeoJsonCollection>(() => {
    const airports = new Set(routes.flatMap(({ from, to }) => [from, to]));
    return {
      type: "FeatureCollection",
      features: [
        ...routes.flatMap(({ from, to }) => {
          const a = resolveRef(from);
          const b = resolveRef(to);
          if (!a || !b) return [];
          return {
            type: "Feature" as const,
            properties: { kind: "route" },
            geometry: coordinatesToGeometry(makeArcCoordinates(a, b)),
          };
        }),
        ...[...airports].flatMap((code) => {
          const at = resolveRef(code);
          if (!at) return [];
          return {
            type: "Feature" as const,
            properties: { kind: "airport" },
            geometry: { type: "Point" as const, coordinates: at },
          };
        }),
      ],
    };
  }, [routes]);

  const layers = useMemo<OverlayLayer[]>(() => {
    const source = `home-routes-${id}`;
    const round = { "line-cap": "round", "line-join": "round" };
    const route: OverlayLayer["filter"] = ["==", ["get", "kind"], "route"];
    const lines: OverlayLayer[] = [
      {
        id: `${source}-glow`,
        source,
        type: "line",
        filter: route,
        layout: round,
        paint: {
          "line-color": color,
          "line-width": width * 5,
          "line-blur": width * 3,
          "line-opacity": shown ? glow * 1.5 : 0,
        },
      },
      {
        id: `${source}-line`,
        source,
        type: "line",
        filter: route,
        layout: round,
        paint: {
          "line-color": color,
          "line-width": width,
          "line-opacity": shown ? 1 : 0,
        },
      },
    ];
    if (!airportColor || !airportRing) return lines;
    return [
      ...lines,
      {
        id: `${source}-airport`,
        source,
        type: "circle",
        filter: ["==", ["get", "kind"], "airport"],
        paint: {
          "circle-radius": 3.4,
          "circle-color": airportColor,
          "circle-stroke-color": airportRing,
          "circle-stroke-width": 2,
          "circle-opacity": shown ? 1 : 0,
          "circle-stroke-opacity": shown ? 1 : 0,
        },
      },
    ];
  }, [id, color, glow, width, airportColor, airportRing, shown]);

  useGeoJsonOverlay(`home-routes-${id}`, data, layers);
  return null;
}
