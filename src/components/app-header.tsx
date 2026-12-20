"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Github } from "lucide-react";

import { cn } from "@/lib/utils";
import { SiteNavMenu, defaultSiteNavItems } from "@/components/site-nav-menu";

const appHeaderNavItems = [
  ...defaultSiteNavItems,
  { label: "Examples", href: "/#showcase" },
  {
    label: "GitHub",
    href: "https://github.com/ridemountainpig/flightcn",
    external: true,
  },
];

const navLinks = [
  { label: "Docs", href: "/docs", match: (p: string) => p.startsWith("/docs") },
  {
    label: "Playground",
    href: "/playground",
    match: (p: string) => p === "/playground",
  },
  { label: "Blocks", href: "/blocks", match: (p: string) => p === "/blocks" },
  {
    label: "Recipes",
    href: "/recipes",
    match: (p: string) => p.startsWith("/recipes"),
  },
  {
    label: "Passport",
    href: "/passport",
    match: (p: string) => p === "/passport",
  },
];

export function AppHeader({
  tone = "day",
  className,
}: {
  /** "night" for the dark marketing pages. */
  tone?: "day" | "night";
  className?: string;
}) {
  const pathname = usePathname();
  return (
    <header
      className={cn(
        "relative z-[1200] border-b border-slate-200 bg-transparent py-5 text-slate-950",
        tone === "night" && "border-white/8",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="Go to homepage"
            className="pressable group flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white sm:size-9"
          >
            <Image
              src="/flightcn-icon.svg"
              alt="flightcn icon"
              width={24}
              height={24}
              className="app-logo-plane h-5 w-5 shrink-0 object-contain sm:h-7 sm:w-7"
            />
          </Link>
          <Link
            href="/"
            tabIndex={-1}
            className="text-xl font-semibold tracking-[-0.055em]"
          >
            flightcn
          </Link>
        </div>

        <nav
          aria-label="Main navigation"
          className="hidden shrink-0 items-center gap-1 text-sm text-slate-600 md:flex"
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.match(pathname) ? "page" : undefined}
              className="app-nav-link"
            >
              {link.label}
            </Link>
          ))}
          <a
            href="https://github.com/ridemountainpig/flightcn"
            className="pressable ml-3 inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-white hover:bg-slate-800"
          >
            <Github size={15} aria-hidden="true" />
            GitHub
            <ArrowUpRight
              size={14}
              className="link-arrow -ml-0.5 text-slate-400"
            />
          </a>
        </nav>
        <div className="md:hidden">
          <SiteNavMenu
            items={appHeaderNavItems}
            panelClassName={tone === "night" ? "theme-night" : undefined}
          />
        </div>
      </div>
    </header>
  );
}
