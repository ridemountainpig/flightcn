"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Fan, Plane } from "lucide-react";

import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageHorizon } from "@/components/page-horizon";
import { DocsMapMountWhenVisible } from "@/components/docs/docs-map-mount-when-visible";
import { recipesConfig } from "@/components/recipes/recipes-config";

export function RecipesPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="bg-background min-h-screen overflow-x-clip text-slate-950"
    >
      <div className="site-shell">
        <AppHeader />

        <section
          id="page-content"
          tabIndex={-1}
          className="relative isolate pt-10 pb-28 sm:pt-14 sm:pb-40"
        >
          <PageHorizon />
          <p className="section-kicker">Recipes</p>
          <h1 className="section-title mt-4">
            Real flight features, step by step.
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-7 text-slate-600">
            Complete walkthroughs for the things people actually build with
            flightcn — a live tracker, an airline network, a personal flight
            map, day and night along a red-eye, jet-stream tailwinds, the best
            window seat, ETOPS diversion areas, detours around closed airspace
            and local arrival times. Each recipe ships a working demo, the data
            format, and the full component to copy.
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span>Want ready-made UI instead?</span>
            <Link
              href="/blocks"
              className="inline-flex items-center gap-1 font-medium text-orange-700 hover:text-orange-800"
            >
              Browse blocks
              <ArrowUpRight
                size={14}
                className="link-arrow"
                aria-hidden="true"
              />
            </Link>
          </p>
        </section>

        <DeparturesBoard />

        <RecipeRoute />

        <AppFooter />
      </div>
    </main>
  );
}

function flightCode(index: number) {
  return `FC ${String(101 + index)}`;
}

/** An airport departures board that doubles as the table of contents. */
function DeparturesBoard() {
  return (
    <section
      aria-labelledby="departures-title"
      className="code-surface relative mt-10 overflow-hidden rounded-2xl border border-white/10 bg-[#0b1018] text-slate-200 shadow-[0_30px_60px_-40px_rgb(14_20_32/0.6)] sm:mt-14"
    >
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
        <h2
          id="departures-title"
          className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.25em] text-amber-300 uppercase"
        >
          <Fan
            size={16}
            aria-hidden="true"
            className="text-amber-300/80 motion-safe:animate-[spin_4s_linear_infinite]"
          />
          Departures
        </h2>
        <p className="font-mono text-[11px] tracking-[0.15em] text-slate-400 uppercase">
          {recipesConfig.length} recipes · all boarding
        </p>
      </div>
      <div className="font-mono text-[13px]">
        <div
          aria-hidden="true"
          className="hidden grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,14rem)_7rem] gap-4 px-6 py-2 text-[10px] tracking-[0.2em] text-slate-500 uppercase md:grid"
        >
          <span>Flight</span>
          <span>Destination</span>
          <span>Via</span>
          <span className="text-right">Status</span>
        </div>
        <ol className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {recipesConfig.map((recipe, index) => (
            <li key={recipe.slug}>
              <a
                href={`#${recipe.slug}`}
                className="group grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 px-4 py-2.5 transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.06] sm:px-6 md:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,14rem)_7rem]"
              >
                <span className="text-amber-300">{flightCode(index)}</span>
                <span className="truncate text-slate-100 uppercase group-hover:text-white">
                  {recipe.navTitle}
                </span>
                <span className="hidden truncate text-slate-400 md:block">
                  {recipe.components[0]?.name}
                </span>
                <span className="hidden items-center justify-end gap-2 text-[11px] tracking-[0.15em] text-emerald-300 uppercase md:flex">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-emerald-400 motion-safe:animate-pulse"
                  />
                  Boarding
                </span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * The recipes as legs of one route. A dashed flight path runs down the left
 * rail with a waypoint per recipe, and a plane rides the rail as you scroll
 * (it is sticky inside the rail, so no scroll listener is needed).
 */
function RecipeRoute() {
  const routeRef = useRef<HTMLDivElement>(null);
  const [activeLeg, setActiveLeg] = useState<number | null>(null);

  // Which leg sits in the middle of the screen, for the progress dashes.
  useEffect(() => {
    const route = routeRef.current;
    if (!route) return;
    const legs = Array.from(route.querySelectorAll<HTMLElement>("[data-leg]"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveLeg(Number((entry.target as HTMLElement).dataset.leg));
          }
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    const routeObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setActiveLeg(null);
    });
    legs.forEach((leg) => observer.observe(leg));
    routeObserver.observe(route);
    return () => {
      observer.disconnect();
      routeObserver.disconnect();
    };
  }, []);

  return (
    <div ref={routeRef} className="relative mt-14 sm:mt-20">
      <LegProgress active={activeLeg} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[11px] w-px bg-[repeating-linear-gradient(to_bottom,var(--color-slate-300)_0_6px,transparent_6px_12px)] sm:left-[15px]"
      >
        <div className="sticky top-[45vh] -ml-[11px] flex size-[23px] items-center justify-center rounded-full border border-orange-200 bg-white text-orange-600 shadow-sm">
          <Plane size={13} className="rotate-[135deg]" />
        </div>
      </div>
      <ol className="flex flex-col gap-16 sm:gap-24">
        {recipesConfig.map((recipe, index) => (
          <RecipeLeg key={recipe.slug} index={index} />
        ))}
      </ol>
    </div>
  );
}

/** The launch video's chapter dashes, pinned bottom-right while you read. */
function LegProgress({ active }: { active: number | null }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed bottom-6 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-2.5 backdrop-blur transition-opacity duration-300 lg:flex ${
        active === null ? "opacity-0" : "opacity-100"
      }`}
    >
      {recipesConfig.map((recipe, index) => (
        <span
          key={recipe.slug}
          className={`h-[2px] rounded-full transition-[width,background-color] duration-300 ${
            index === active
              ? "w-7 bg-orange-500"
              : index < (active ?? -1)
                ? "w-3.5 bg-slate-400"
                : "w-3.5 bg-slate-300"
          }`}
        />
      ))}
    </div>
  );
}

function RecipeLeg({ index }: { index: number }) {
  const recipe = recipesConfig[index];
  const Demo = recipe.demo;
  const total = String(recipesConfig.length).padStart(2, "0");
  return (
    <li
      id={recipe.slug}
      data-leg={index}
      aria-label={recipe.title}
      className="relative scroll-mt-24 pl-10 sm:pl-14"
    >
      <span
        aria-hidden="true"
        className="absolute top-1 left-[5px] size-[13px] rounded-full border-2 border-orange-500 bg-white sm:left-[9px]"
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-10">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tracking-[0.18em] text-slate-500 uppercase">
            <span className="text-orange-700">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span aria-hidden="true">/ {total}</span>
            <span aria-hidden="true">·</span>
            <span className="text-orange-700">{recipe.navTitle}</span>
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-[-0.035em] text-balance text-slate-950 sm:text-[28px] sm:leading-[1.15]">
            <Link
              href={`/recipes/${recipe.slug}`}
              className="hover:text-orange-700"
            >
              {recipe.title}
            </Link>
          </h2>
          <p className="mt-3 text-[15px] leading-7 text-slate-600">
            {recipe.description}
          </p>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
            {recipe.components.map((component) => (
              <li key={component.name}>
                <Link
                  href={component.href}
                  className="font-mono text-xs text-orange-700/80 transition-colors hover:text-orange-700"
                >
                  {`<${component.name} />`}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={`/recipes/${recipe.slug}`}
            aria-label={`Read the recipe: ${recipe.title}`}
            className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-orange-700 hover:text-orange-800"
          >
            Read the recipe
            <ArrowUpRight size={14} className="link-arrow" aria-hidden="true" />
          </Link>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_18px_40px_-28px_rgb(14_20_32/0.35)]">
          <DocsMapMountWhenVisible placeholderClassName="flex h-72 w-full items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500 sm:h-96 lg:h-[480px]">
            <Demo />
          </DocsMapMountWhenVisible>
        </div>
      </div>
    </li>
  );
}
