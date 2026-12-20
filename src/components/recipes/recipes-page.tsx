"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { DocsMapMountWhenVisible } from "@/components/docs/docs-map-mount-when-visible";
import { recipesConfig } from "@/components/recipes/recipes-config";
import { cn } from "@/lib/utils";

const restIndexes = recipesConfig.map((_, index) => index).slice(1);
const splitAt = Math.ceil(restIndexes.length / 2);
const recipeColumns = [
  restIndexes.slice(0, splitAt),
  restIndexes.slice(splitAt),
].filter((column) => column.length > 0);

export function RecipesPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="bg-background min-h-screen text-slate-950"
    >
      <div className="site-shell">
        <AppHeader />

        <section id="page-content" tabIndex={-1} className="pt-10 sm:pt-14">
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

        <div className="mt-10 flex flex-col gap-4 sm:mt-14">
          {renderRecipeCard(0)}
          {/* Two columns on desktop so each card keeps its own height instead
              of stretching to the taller demo beside it. Each column holds a
              contiguous run of recipes, so DOM, tab and reading order all
              follow the numbers, and on mobile the columns simply stack. */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            {recipeColumns.map((column) => (
              <div
                key={column[0]}
                className="flex min-w-0 flex-col gap-4 lg:flex-1"
              >
                {column.map((index) => renderRecipeCard(index))}
              </div>
            ))}
          </div>
        </div>

        <AppFooter />
      </div>
    </main>
  );
}

function renderRecipeCard(index: number) {
  const recipe = recipesConfig[index];
  const Demo = recipe.demo;
  return (
    <article
      key={recipe.slug}
      aria-label={recipe.title}
      className={cn(
        "group flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-2 transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-[0_18px_40px_-24px_rgb(14_20_32/0.35)]",
      )}
    >
      <DocsMapMountWhenVisible placeholderClassName="flex h-72 w-full items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500 sm:h-96 lg:h-[480px]">
        <Demo />
      </DocsMapMountWhenVisible>
      <div className="flex flex-1 flex-col px-4 pt-5 pb-4 sm:px-5">
        <div className="flex items-center gap-3 font-mono text-[10px] tracking-[0.15em] text-slate-500 uppercase">
          <span className="text-orange-700">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="truncate">
            {recipe.components.map((c) => c.name).join(" · ")}
          </span>
        </div>
        <h2 className="mt-2.5 text-lg font-medium tracking-[-0.02em] text-slate-950 sm:text-xl">
          <Link
            href={`/recipes/${recipe.slug}`}
            className="hover:text-orange-700"
          >
            {recipe.title}
          </Link>
        </h2>
        <p className="mt-2 max-w-2xl flex-1 text-sm leading-6 text-slate-600">
          {recipe.description}
        </p>
        <Link
          href={`/recipes/${recipe.slug}`}
          aria-label={`Read the recipe: ${recipe.title}`}
          className="mt-4 inline-flex items-center gap-1 self-start text-sm font-medium text-orange-700 hover:text-orange-800"
        >
          Read the recipe
          <ArrowUpRight size={14} className="link-arrow" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
