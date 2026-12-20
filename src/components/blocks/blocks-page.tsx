"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageHorizon } from "@/components/page-horizon";
import { BlockCard } from "@/components/blocks/block-card";
import { blocksConfig } from "@/components/blocks/blocks-config";
import {
  DocsSidebar,
  type DocsSidebarGroup,
} from "@/components/docs/docs-sidebar";
import { PLAYGROUND_HREFS } from "@/components/product-switcher";

/** The index follows the block categories so the satellite block isn't buried. */
const BLOCK_GROUPS: readonly DocsSidebarGroup[] = (
  ["Flight", "Satellite"] as const
).map((category) => ({
  title: category,
  items: blocksConfig
    .filter((block) => block.category === category)
    .map((block) => ({ href: `/blocks#${block.id}`, label: block.title })),
}));

const PLAYGROUND_LINKS = [
  { href: PLAYGROUND_HREFS.flight, label: "Flight playground" },
  { href: PLAYGROUND_HREFS.satellite, label: "Satellite playground" },
];

export function BlocksPage() {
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
          <p className="section-kicker">Blocks</p>
          <h1 className="section-title mt-4">
            Building blocks for flight and orbital interfaces.
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-7 text-slate-600">
            Larger, production-ready compositions built from flightcn components
            — dashboards, pickers, and trackers you can drop into your app with
            a single shadcn command, then own and restyle.
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span>Want to compose your own?</span>
            {PLAYGROUND_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="inline-flex items-center gap-1 font-medium text-orange-700 hover:text-orange-800"
              >
                {link.label}
                <ArrowUpRight
                  size={14}
                  className="link-arrow"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </p>
        </section>
        <div className="relative mt-10 grid gap-6 sm:mt-14 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-14">
          <DocsSidebar groups={BLOCK_GROUPS} label="Browse blocks" />
          <div className="flex min-w-0 flex-col gap-16 sm:gap-20">
            {blocksConfig.map((block) => (
              <BlockCard key={block.id} block={block} />
            ))}
          </div>
        </div>
        <AppFooter />
      </div>
    </main>
  );
}
