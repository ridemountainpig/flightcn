"use client";

import dynamic from "next/dynamic";
import { preconnect } from "react-dom";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { blocksConfig } from "@/components/blocks/blocks-config";
import { recipesConfig } from "@/components/recipes/recipes-config";
import { InstallCommandCopy } from "./install-command-copy";
import { allAirports, flightInstallItem } from "./home-config";

const HeroGlobe = dynamic(
  () => import("./hero-globe").then((m) => m.HeroGlobe),
  { ssr: false, loading: () => null },
);

const stats = [
  { value: blocksConfig.length, label: "Blocks" },
  { value: recipesConfig.length, label: "Recipes" },
  { value: allAirports.length.toLocaleString("en-US"), label: "Airports" },
];

export function HeroSection() {
  // Only the home page draws a map above the fold: open its hosts early.
  preconnect("https://basemaps.cartocdn.com", { crossOrigin: "anonymous" });
  preconnect("https://tiles.basemaps.cartocdn.com", {
    crossOrigin: "anonymous",
  });
  preconnect("https://gibs.earthdata.nasa.gov", { crossOrigin: "anonymous" });

  return (
    <section
      id="page-content"
      tabIndex={-1}
      className="relative -mx-5 flex flex-col sm:-mx-8 lg:min-h-[max(680px,calc(100svh-81px))] lg:justify-center"
    >
      {/* The globe: under the copy on large screens, above it on small ones. */}
      <div
        aria-hidden="true"
        className="relative order-first h-[340px] overflow-hidden sm:h-[460px] lg:absolute lg:inset-y-0 lg:right-0 lg:left-[22%] lg:h-auto max-lg:[&_.maplibregl-ctrl-bottom-right]:top-1 max-lg:[&_.maplibregl-ctrl-bottom-right]:bottom-auto"
      >
        <HeroGlobe />
        <div className="hero-shade pointer-events-none absolute inset-0" />
      </div>

      <div className="hero-entry relative z-10 -mt-24 px-5 sm:-mt-28 sm:px-8 lg:mt-0 lg:max-w-[640px] lg:py-12">
        <Link
          href="/recipes/night-lights-flight-map"
          className="pressable inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/60 py-1 pr-3 pl-1 text-[13px] text-slate-700 hover:border-slate-300 hover:text-slate-950"
        >
          <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[11px] font-semibold text-white">
            New
          </span>
          City lights from NASA Black Marble
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
        <h1 className="mt-7 text-[46px] leading-[0.98] font-semibold tracking-[-0.05em] text-slate-950 sm:text-[64px] xl:text-[80px] dark:[text-shadow:0_2px_30px_rgb(0_0_0/0.65)]">
          Every flight,
          <br />
          <span className="hero-headline-accent">beautifully mapped.</span>
        </h1>
        <p className="mt-6 max-w-[30rem] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
          Routes, live tracking, jet streams and 3D chase cameras. Copy-paste
          React components for MapLibre, starting from two airport codes.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm font-medium">
          <Link
            href="/docs/install/flight"
            className="pressable inline-flex items-center gap-3 rounded-xl bg-slate-950 px-5 py-3.5 text-white hover:bg-slate-800"
          >
            Get started <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <a
            href="#showcase"
            className="inline-flex items-center gap-1 text-slate-700 hover:text-orange-700"
          >
            Live examples{" "}
            <ArrowUpRight size={15} className="link-arrow" aria-hidden="true" />
          </a>
        </div>
        <InstallCommandCopy
          item={flightInstallItem}
          className="mt-7 w-full max-w-lg bg-white/70 backdrop-blur"
        />
        <dl className="mt-9 flex gap-10">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse gap-1">
              <dt className="text-xs text-slate-500">{stat.label}</dt>
              <dd className="text-2xl font-medium tracking-[-0.03em] text-slate-950 tabular-nums">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
