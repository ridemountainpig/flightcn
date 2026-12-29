"use client";

import Link from "next/link";
import { ArrowUpRight, Search, TowerControl } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";

import { Map } from "@/components/ui/map";
import {
  allAirports,
  featuredAirportsForSearch,
  mapStyles,
} from "@/components/home/home-config";
import { FlightAirport } from "@/registry/flight";
import { searchAirports } from "@/lib/flight-airports-search";
import { useResponsiveZoom } from "@/lib/map-responsive-zoom";
import { ChapterKicker } from "@/components/chapter-kicker";
import { WhenNear } from "@/components/home/when-near";

export function AirportSearchSection() {
  const [query, setQuery] = useState("");
  const [selectedAirportCode, setSelectedAirportCode] = useState<string | null>(
    null,
  );
  const deferredQuery = useDeferredValue(query);

  const results = useMemo(() => {
    if (!deferredQuery.trim()) {
      return featuredAirportsForSearch;
    }
    return searchAirports(allAirports, deferredQuery);
  }, [deferredQuery]);

  const selectedAirport = useMemo(() => {
    if (results.length === 0) {
      return null;
    }

    return (
      results.find((airport) => airport.code === selectedAirportCode) ??
      results[0]
    );
  }, [results, selectedAirportCode]);

  const baseZoom = selectedAirport ? 2.8 : 0.9;
  const mapZoom = useResponsiveZoom(baseZoom);

  return (
    <section className="pt-20 sm:pt-28">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <ChapterKicker index={2} total={3}>
            Airport search
          </ChapterKicker>
          <h2 className="section-title mt-4">
            The world, three letters at a time.
          </h2>
          <p className="mt-3 text-[15px] leading-7 text-slate-600">
            {allAirports.length.toLocaleString("en-US")} airports ship with the
            registry. Search by code, city or country, then drop the code into
            your next route.
          </p>
        </div>
        <Link
          href="/airports"
          className="pressable inline-flex items-center gap-1.5 self-start text-sm font-medium text-slate-950 hover:text-orange-700 lg:self-auto"
        >
          Browse the directory
          <ArrowUpRight className="link-arrow size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="relative mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-[0_1px_2px_rgb(14_20_32/0.04),0_24px_48px_-24px_rgb(14_20_32/0.18)] lg:h-136">
        <WhenNear className="h-72 w-full sm:h-96 lg:h-full">
          <Map
            className="h-full w-full"
            viewport={{
              center: selectedAirport
                ? [selectedAirport.longitude, selectedAirport.latitude]
                : [15, 18],
              zoom: mapZoom,
            }}
            onViewportChange={() => {}}
            styles={mapStyles}
            projection={{ type: "globe" }}
          >
            {results.map((airport) => {
              const isActive = airport.code === selectedAirport?.code;

              return (
                <FlightAirport
                  key={airport.code}
                  code={airport.code}
                  showLabel={isActive}
                  markerContent={
                    <div
                      className={`rounded-full border-2 border-white shadow-lg ${
                        isActive
                          ? "h-4 w-4 bg-orange-600"
                          : "h-3 w-3 bg-slate-500"
                      }`}
                    />
                  }
                />
              );
            })}
          </Map>
        </WhenNear>

        {/* A floating directory, like a map app's side sheet. */}
        <div className="flex flex-col border-t border-slate-200 bg-white lg:absolute lg:top-3 lg:bottom-3 lg:left-3 lg:w-80 lg:rounded-xl lg:border lg:shadow-[0_12px_32px_-12px_rgb(14_20_32/0.3)]">
          <label className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 focus-within:bg-slate-50">
            <Search
              className="size-4 shrink-0 text-slate-500"
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search airports"
              placeholder="TPE, Tokyo, Taiwan…"
              className="w-full bg-transparent text-sm text-slate-950 outline-none placeholder:text-slate-500"
            />
          </label>
          {results.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
              <TowerControl
                className="size-6 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm text-slate-600">
                No airport matches that search.
              </p>
            </div>
          ) : (
            <ul className="custom-scrollbar max-h-80 min-h-0 flex-1 overflow-y-auto p-1.5 lg:max-h-none">
              {results.map((airport) => {
                const isActive = airport.code === selectedAirport?.code;
                return (
                  <li key={airport.code}>
                    <button
                      type="button"
                      onClick={() => setSelectedAirportCode(airport.code)}
                      aria-pressed={isActive}
                      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        isActive ? "bg-orange-50" : "hover:bg-slate-100"
                      }`}
                    >
                      <span
                        className={`w-10 shrink-0 font-mono text-sm font-semibold ${
                          isActive ? "text-orange-700" : "text-slate-950"
                        }`}
                      >
                        {airport.code}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-slate-950">
                          {airport.city}
                          <span className="text-slate-500">
                            {" "}
                            · {airport.country}
                          </span>
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {airport.name}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
