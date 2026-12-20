"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Armchair,
  Blocks,
  BookOpen,
  Building2,
  ChefHat,
  ChevronDown,
  Clock,
  Download,
  Footprints,
  LayoutGrid,
  LifeBuoy,
  MapPin,
  MountainSnow,
  Network,
  Orbit,
  Plane,
  Radar,
  Route,
  Satellite,
  ShieldBan,
  SlidersHorizontal,
  Spline,
  SunMoon,
  Tag,
  TowerControl,
  Video,
  Waves,
  Waypoints,
  Wind,
  type LucideIcon,
} from "lucide-react";

/**
 * Small glyphs for sidebar entries, keyed by label (or an item's `icon`).
 * Kept here rather than passed as props so server pages can build the
 * groups: component references cannot cross the client boundary.
 */
const SIDEBAR_ICONS: Record<string, LucideIcon> = {
  Introduction: BookOpen,
  "Install flight": Download,
  "Install satellite": Download,
  Overview: LayoutGrid,
  FlightAirport: TowerControl,
  FlightRoute: Spline,
  FlightRoutes: Route,
  FlightMultiRoute: Waypoints,
  FlightRouteLabel: Tag,
  FlightTracker: Plane,
  AircraftTrail: Footprints,
  FlightNetwork: Network,
  FlightRange: Radar,
  DayNightTerminator: SunMoon,
  NightLightsLayer: Building2,
  JetStreamLayer: Wind,
  WindowViewGuide: Armchair,
  EtopsLayer: LifeBuoy,
  AirspaceAvoidanceLayer: ShieldBan,
  FlightFlow: Waves,
  FlightTimeZoneStrip: Clock,
  FlightAltitudeProfile: MountainSnow,
  FlightChaseCamera: Video,
  SatelliteOrbit: Orbit,
  SatelliteOrbits: Satellite,
  Recipes: ChefHat,
  Blocks: Blocks,
  Playground: SlidersHorizontal,
  Airports: MapPin,
};

export type DocsSidebarGroup = {
  title: string;
  items: readonly { href: string; label: string; icon?: string }[];
};

/**
 * The hash of the section in view on a page of component docs, so the
 * sidebar can follow the reader while they scroll.
 */
function useSectionInView(ids: readonly string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const sections = ids.flatMap((id) => {
      const element = document.getElementById(id);
      return element ? [element] : [];
    });
    if (sections.length === 0) return;
    const observer = new IntersectionObserver(
      () => {
        const current = sections.find(
          (section) => section.getBoundingClientRect().bottom > 120,
        );
        setActive(current?.id ?? null);
      },
      { rootMargin: "-80px 0px -65% 0px", threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [ids]);
  return active;
}

function SidebarLinks({
  groups,
  onNavigate,
}: {
  groups: readonly DocsSidebarGroup[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const anchorIds = groups.flatMap((group) =>
    group.items.flatMap((item) => {
      const [path, hash] = item.href.split("#");
      return hash && path === pathname ? [hash] : [];
    }),
  );
  const [ids] = useState(() => anchorIds);
  const inView = useSectionInView(ids);

  const isActive = (href: string) => {
    const [path, hash] = href.split("#");
    if (path !== pathname) return false;
    if (hash) return hash === inView;
    // A page link is current unless one of its sections is.
    return !groups.some((group) =>
      group.items.some((item) => item.href === `${path}#${inView}`),
    );
  };

  return (
    <nav aria-label="Documentation" className="space-y-7">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-2 font-mono text-[10px] tracking-[0.15em] text-slate-500 uppercase">
            {group.title}
          </p>
          <ul className="space-y-px">
            {group.items.map((item) => {
              const current = isActive(item.href);
              const Icon = SIDEBAR_ICONS[item.icon ?? item.label];
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className="group relative flex min-h-8 items-center gap-2.5 rounded-md px-3 py-1.5 text-[13px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 aria-[current=page]:bg-orange-50 aria-[current=page]:font-medium aria-[current=page]:text-orange-800"
                  >
                    {Icon ? (
                      <Icon
                        size={15}
                        strokeWidth={1.75}
                        aria-hidden="true"
                        className="shrink-0 text-slate-400 transition-colors group-hover:text-slate-600 group-aria-[current=page]:text-orange-600"
                      />
                    ) : null}
                    <span className="min-w-0 truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Docs navigation: a sticky column on large screens, a menu on small ones. */
export function DocsSidebar({
  groups,
  label = "Browse the docs",
}: {
  groups: readonly DocsSidebarGroup[];
  /** The small-screen menu button's text. */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="pressable flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-950"
        >
          {label}
          <ChevronDown
            className={`size-4 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
        {open ? (
          <div className="mt-2 max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
            <SidebarLinks groups={groups} onNavigate={() => setOpen(false)} />
          </div>
        ) : null}
      </div>
      <aside className="custom-scrollbar hidden lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:pr-2 lg:pb-8">
        <SidebarLinks groups={groups} />
      </aside>
    </>
  );
}
