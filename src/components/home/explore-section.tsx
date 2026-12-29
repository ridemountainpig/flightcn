import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

import { blocksConfig } from "@/components/blocks/blocks-config";
import { recipesConfig } from "@/components/recipes/recipes-config";
import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils";
import { ChapterKicker } from "@/components/chapter-kicker";

/** A small great-circle arc between two airports, for tile artwork. */
function ArcArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 90"
      fill="none"
      aria-hidden="true"
      className={cn("h-auto w-full text-orange-600", className)}
    >
      <path
        d="M14 76 C 70 4, 170 4, 226 76"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="4 5"
        opacity="0.55"
      />
      <path
        d="M14 76 C 50 30, 90 18, 128 20"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="14" cy="76" r="4" fill="currentColor" />
      <circle cx="226" cy="76" r="4" fill="currentColor" opacity="0.55" />
      <path
        d="M128 14 l9 6 -9 6 2 -6z"
        fill="currentColor"
        transform="rotate(-4 128 20)"
      />
    </svg>
  );
}

function Tile({
  href,
  kicker,
  title,
  body,
  className,
  children,
}: {
  href: string;
  kicker: string;
  title: string;
  body: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-[0_18px_40px_-24px_rgb(14_20_32/0.35)] sm:p-7",
        className,
      )}
    >
      <p className="font-mono text-[10px] tracking-[0.15em] text-slate-500 uppercase">
        {kicker}
      </p>
      <h3 className="mt-3 flex items-center gap-2 text-xl font-medium tracking-[-0.03em] text-slate-950">
        {title}
        <ArrowUpRight
          className="size-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-orange-700"
          aria-hidden="true"
        />
      </h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">{body}</p>
      {children}
    </Link>
  );
}

/** Where to go after the showcase: recipes, blocks, playground, passport. */
export function ExploreSection() {
  const recipes = recipesConfig.slice(0, 7);
  const blocks = blocksConfig.filter((block) => block.category === "Flight");

  return (
    <section className="pt-20 sm:pt-28">
      <ChapterKicker index={3} total={3}>
        Explore
      </ChapterKicker>
      <h2 className="section-title mt-4 max-w-2xl">
        From one route to a whole product.
      </h2>
      <p className="mt-3 max-w-2xl text-[15px] leading-7 text-slate-600">
        Step-by-step recipes, drop-in blocks and a playground to compose your
        own, all built from the same components.
      </p>

      <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        <Tile
          href="/recipes"
          kicker={`${recipesConfig.length} recipes`}
          title="Recipes"
          body="Real flight features, step by step: live trackers, airline networks, jet streams, window seats and more."
          className="lg:row-span-2"
        >
          <ul className="mt-6 divide-y divide-slate-200 border-t border-slate-200">
            {recipes.map((recipe, index) => (
              <li
                key={recipe.slug}
                className="flex items-center gap-3 py-3 text-sm text-slate-700"
              >
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {recipe.navTitle}
              </li>
            ))}
          </ul>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium text-orange-700">
            All {recipesConfig.length} recipes
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </Tile>

        <Tile
          href="/blocks"
          kicker={`${blocksConfig.length} blocks`}
          title="Blocks"
          body="Dashboards, pickers and trackers you install with one command, then own and restyle."
          className="lg:col-span-2"
        >
          <div className="mt-5 flex flex-wrap gap-1.5">
            {blocks.map((block) => (
              <span
                key={block.id}
                className="rounded-full border border-slate-200 px-2.5 py-1 font-mono text-[11px] text-slate-600"
              >
                {block.title}
              </span>
            ))}
          </div>
        </Tile>

        <Tile
          href="/playground"
          kicker="Compose"
          title="Playground"
          body="Stack layers on one map, tune every prop, then copy the code or share the link."
        >
          <ArcArt className="mt-6" />
        </Tile>

        <Tile
          href="/passport"
          kicker="No sign-up"
          title="Flight Passport"
          body="Paste your flights and get a lifetime map, travel stats and a year in review to share."
        >
          <div className="mt-6 grid grid-cols-3 gap-2 border-t border-slate-200 pt-4">
            {[
              ["42", "flights"],
              ["137k", "km"],
              ["12", "countries"],
            ].map(([value, label]) => (
              <div key={label}>
                <p className="text-lg font-medium tracking-[-0.03em] text-slate-950 tabular-nums">
                  {value}
                </p>
                <p className="text-xs text-slate-500">{label}</p>
              </div>
            ))}
          </div>
        </Tile>
      </div>
    </section>
  );
}

/** The closing call to action, just above the footer. */
const INSTALL_COMMAND = "npx shadcn@latest add @flightcn/flight";

/**
 * The launch video's last frame: the night limb of the Earth under the
 * wordmark, one install command, and the way in.
 */
export function TakeoffSection() {
  return (
    <section className="pt-20 pb-6 sm:pt-28">
      <div className="code-surface relative isolate overflow-hidden rounded-2xl border border-white/10 bg-[#05070b] px-6 pt-14 pb-52 text-center sm:px-12 sm:pt-20 sm:pb-72">
        {/* eslint-disable-next-line @next/next/no-img-element -- decorative still */}
        <img
          src="/images/horizon-night.webp"
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[62%] w-full object-cover object-[50%_32%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-24 -z-10 mx-auto h-64 max-w-4xl rounded-full bg-[radial-gradient(closest-side,rgb(255_173_66/0.18),transparent)]"
        />
        <p className="font-mono text-[11px] tracking-[0.25em] text-[#ffb547] uppercase">
          Cleared for takeoff
        </p>
        <h2 className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-white [text-shadow:0_2px_24px_rgb(0_0_0/0.6)] sm:text-6xl">
          Your first route is
          <br />
          one command away.
        </h2>
        <div className="mx-auto mt-8 flex max-w-xl items-center gap-3 rounded-xl border border-white/10 bg-[#0b1018]/90 py-2 pr-2 pl-4 text-left font-mono text-[13px] text-slate-200 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.8)] backdrop-blur sm:text-sm">
          <span aria-hidden="true" className="text-[#ffb547]">
            $
          </span>
          <code className="min-w-0 flex-1 truncate">{INSTALL_COMMAND}</code>
          <CopyButton text={INSTALL_COMMAND} label="Copy install command" />
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/docs/install/flight"
            className="pressable inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-medium text-slate-950 hover:bg-slate-200"
          >
            Get started <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link
            href="/recipes"
            className="pressable inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-5 py-3 text-sm font-medium text-white backdrop-blur hover:bg-white/10"
          >
            Browse recipes
          </Link>
        </div>
      </div>
    </section>
  );
}
