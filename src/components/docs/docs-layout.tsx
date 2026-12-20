import Link from "next/link";
import type { ReactNode } from "react";

import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";

import { componentDocs, satelliteComponentDocs } from "./component-docs-config";
import { DocsSidebar, type DocsSidebarGroup } from "./docs-sidebar";

const DOCS_GROUPS: readonly DocsSidebarGroup[] = [
  {
    title: "Getting started",
    items: [
      { href: "/docs", label: "Introduction" },
      { href: "/docs/install/flight", label: "Install flight" },
      { href: "/docs/install/satellite", label: "Install satellite" },
    ],
  },
  {
    title: "Flight",
    items: [
      { href: "/docs/flight", label: "Overview" },
      ...componentDocs.map((doc) => ({
        href: `/docs/flight#${doc.id}`,
        label: doc.name,
      })),
    ],
  },
  {
    title: "Satellite",
    items: [
      { href: "/docs/satellite", label: "Overview" },
      ...satelliteComponentDocs.map((doc) => ({
        href: `/docs/satellite#${doc.id}`,
        label: doc.name,
      })),
    ],
  },
  {
    title: "Build",
    items: [
      { href: "/recipes", label: "Recipes" },
      { href: "/blocks", label: "Blocks" },
      { href: "/playground", label: "Playground" },
      { href: "/airports", label: "Airports" },
    ],
  },
];

/** A docs page's title block: breadcrumb, title, lede and extras. */
export function DocsPageHeader({
  crumb,
  title,
  description,
  children,
}: {
  crumb: string;
  title: string;
  description: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header
      id="page-content"
      tabIndex={-1}
      className="border-b border-slate-200 pb-8"
    >
      <p className="flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-slate-500 uppercase">
        <Link href="/docs" className="hover:text-slate-950">
          Docs
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-orange-700">{crumb}</span>
      </p>
      <h1 className="mt-4 text-4xl font-medium tracking-[-0.05em] text-slate-950 sm:text-5xl">
        {title}
      </h1>
      <div className="mt-4 max-w-2xl text-[15px] leading-7 text-slate-600">
        {description}
      </div>
      {children}
    </header>
  );
}

/** Header, sidebar and footer shared by every docs page. */
export function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="bg-background min-h-screen text-slate-950"
    >
      <div className="site-shell">
        <AppHeader />
        <div className="mt-8 grid gap-6 lg:mt-10 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-14">
          <DocsSidebar groups={DOCS_GROUPS} />
          <div className="min-w-0">{children}</div>
        </div>
        <AppFooter />
      </div>
    </main>
  );
}
