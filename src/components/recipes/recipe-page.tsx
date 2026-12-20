"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { DocsMapMountWhenVisible } from "@/components/docs/docs-map-mount-when-visible";
import { InstallCommandCopy } from "@/components/home/install-command-copy";
import {
  recipesConfig,
  type RecipeConfig,
} from "@/components/recipes/recipes-config";
import { CopyButton } from "@/components/ui/copy-button";
import { ShikiCodeBlock } from "@/components/ui/shiki-code-block";

function RecipeCodeBlock({ label, code }: { label: string; code: string }) {
  return (
    <div className="code-surface min-w-0 overflow-hidden rounded-2xl bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 px-4 font-mono text-[10px] text-slate-300">
        <span>{label}</span>
        <CopyButton
          text={code}
          label={`Copy ${label.toLowerCase()}`}
          className="hover:bg-white/10"
        />
      </div>
      <div className="custom-scrollbar max-h-[560px] max-w-full overflow-auto px-4 py-4 text-xs leading-6">
        <ShikiCodeBlock code={code} />
      </div>
    </div>
  );
}

/** One step on a numbered rail, matching the install guide. */
function RecipeStep({
  id,
  number,
  title,
  last,
  children,
}: {
  id: string;
  number: string;
  title: string;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      id={id}
      className="relative grid scroll-mt-6 grid-cols-[2.25rem_minmax(0,1fr)] gap-x-5 pb-14 sm:gap-x-7"
    >
      {last ? null : (
        <span
          aria-hidden="true"
          className="absolute top-10 bottom-2 left-[1.125rem] w-px -translate-x-1/2 bg-slate-200"
        />
      )}
      <span className="flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white font-mono text-[11px] font-medium text-orange-700">
        {number}
      </span>
      <div className="min-w-0 pt-1.5">
        <h2 className="text-xl font-medium tracking-[-0.03em] text-slate-950">
          {title}
        </h2>
        {children}
      </div>
    </li>
  );
}

export function RecipePage({ recipe }: { recipe: RecipeConfig }) {
  const Demo = recipe.demo;
  // The next three recipes, wrapping around the list.
  const at = recipesConfig.findIndex((other) => other.slug === recipe.slug);
  const moreRecipes = [1, 2, 3].map(
    (offset) => recipesConfig[(at + offset) % recipesConfig.length],
  );

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="bg-background min-h-screen text-slate-950"
    >
      <div className="site-shell">
        <AppHeader />

        <section id="page-content" tabIndex={-1} className="pt-10 sm:pt-14">
          <Link
            href="/recipes"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.12em] text-slate-500 uppercase transition-colors hover:text-slate-950"
          >
            <ArrowLeft size={12} aria-hidden="true" />
            All recipes
          </Link>
          <p className="section-kicker mt-6">Recipe · Flight</p>
          <h1 className="section-title mt-4 max-w-3xl">{recipe.title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-600 sm:text-[15px]">
            {recipe.intro}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-mono text-[10px] font-medium tracking-[0.15em] text-slate-500 uppercase">
              Built with
            </span>
            <ul className="flex flex-wrap gap-2">
              {recipe.components.map((component) => (
                <li key={component.name}>
                  <Link
                    href={component.href}
                    className="pressable inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-mono text-[11px] text-slate-600 hover:border-orange-600/40 hover:text-slate-950"
                  >
                    {component.name}
                    <ArrowUpRight
                      size={11}
                      className="link-arrow text-slate-400"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <InstallCommandCopy
            item={recipe.installItem}
            className="mt-4 max-w-xl bg-slate-50"
          />
        </section>

        <section
          aria-label={`${recipe.navTitle} demo`}
          className="mt-10 min-w-0 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgb(14_20_32/0.04),0_24px_48px_-24px_rgb(14_20_32/0.18)] sm:mt-12"
        >
          <div>
            <DocsMapMountWhenVisible placeholderClassName="flex h-72 w-full items-center justify-center rounded-xl bg-slate-200 text-sm text-slate-500 sm:h-96 lg:h-[480px]">
              <Demo />
            </DocsMapMountWhenVisible>
          </div>
          <p className="px-3 pt-3 pb-2 text-xs leading-5 text-slate-500">
            {recipe.demoNote}
          </p>
          {recipe.cta ? (
            <p className="mx-3 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200 pt-3 text-sm text-slate-600">
              <span>{recipe.cta.body}</span>
              <Link
                href={recipe.cta.href}
                className="inline-flex items-center gap-1 font-medium text-orange-700 hover:text-orange-800"
              >
                {recipe.cta.label}
                <ArrowUpRight
                  size={14}
                  className="link-arrow"
                  aria-hidden="true"
                />
              </Link>
            </p>
          ) : null}
        </section>

        <div className="mt-12 grid gap-10 sm:mt-16 xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-14">
          <ol className="min-w-0">
            {recipe.steps.map((step, index) => (
              <RecipeStep
                key={step.title}
                id={`step-${index + 1}`}
                number={String(index + 1).padStart(2, "0")}
                title={step.title}
              >
                {step.body.split("\n\n").map((paragraph) => (
                  <p
                    key={paragraph.slice(0, 32)}
                    className="mt-3 max-w-3xl text-[15px] leading-7 text-slate-600"
                  >
                    {paragraph}
                  </p>
                ))}
                {step.code ? (
                  <div className="mt-5">
                    <RecipeCodeBlock label="TSX" code={step.code} />
                  </div>
                ) : null}
              </RecipeStep>
            ))}
            <RecipeStep
              id="full-recipe"
              number="✓"
              title="Copy the complete component"
              last
            >
              <p className="mt-3 max-w-3xl text-[15px] leading-7 text-slate-600">
                Everything from the steps above in one file. Paste it into your
                app after installing{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800">
                  {recipe.installItem}
                </code>
                .
              </p>
              <div className="mt-5">
                <RecipeCodeBlock
                  label="FULL RECIPE · TSX"
                  code={recipe.fullCode}
                />
              </div>
            </RecipeStep>
          </ol>

          <nav
            aria-label="Recipe steps"
            className="hidden xl:sticky xl:top-6 xl:block xl:h-fit"
          >
            <p className="font-mono text-[10px] tracking-[0.15em] text-slate-500 uppercase">
              On this page
            </p>
            <ul className="mt-3 space-y-px border-l border-slate-200">
              {[
                ...recipe.steps.map((step, index) => ({
                  href: `#step-${index + 1}`,
                  label: step.title,
                })),
                { href: "#full-recipe", label: "Full recipe" },
              ].map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="-ml-px block border-l border-transparent py-1.5 pl-4 text-[13px] leading-5 text-slate-600 hover:border-orange-600 hover:text-slate-950"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <section aria-label="More recipes" className="mt-16 sm:mt-24">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="section-kicker">Keep building</p>
              <h2 className="mt-3 text-2xl font-medium tracking-[-0.04em] text-slate-950">
                More recipes
              </h2>
            </div>
            <Link
              href="/recipes"
              className="inline-flex items-center gap-1 text-sm font-medium text-orange-700 hover:text-orange-800"
            >
              All {recipesConfig.length}
              <ArrowUpRight
                size={14}
                className="link-arrow"
                aria-hidden="true"
              />
            </Link>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {moreRecipes.map((other) => (
              <Link
                key={other.slug}
                href={`/recipes/${other.slug}`}
                className="hub-card group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-[0_18px_40px_-24px_rgb(14_20_32/0.35)]"
              >
                <p className="font-mono text-[10px] tracking-[0.15em] text-slate-500 uppercase">
                  {other.components.map((c) => c.name).join(" · ")}
                </p>
                <p className="mt-2.5 text-base font-medium tracking-[-0.02em] text-slate-950">
                  {other.navTitle}
                </p>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">
                  {other.description}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <AppFooter />
      </div>
    </main>
  );
}
