import Link from "next/link";
import { ProductDiagram } from "./product-diagram";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";

import { DocsLayout, DocsPageHeader } from "./docs-layout";

type HubCard = {
  label: string;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  points: readonly string[];
  icon: LucideIcon;
};

export function DocsHubPage({
  eyebrow,
  title,
  description,
  cards,
}: {
  eyebrow: string;
  title: string;
  description: string;
  cards: readonly [HubCard, HubCard];
}) {
  return (
    <DocsLayout>
      <DocsPageHeader crumb={eyebrow} title={title} description={description} />

      <div className="mt-8 grid gap-4 xl:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <Link
              key={card.href}
              href={card.href}
              className="hub-card group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-[0_18px_40px_-24px_rgb(14_20_32/0.35)] sm:p-6"
            >
              <ProductDiagram satellite={card.label === "Satellite"} />
              <div className="flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.15em] text-slate-500 uppercase">
                      {card.label}
                    </p>
                    <h2 className="mt-2 text-xl font-medium tracking-[-0.03em] text-slate-950">
                      {card.title}
                    </h2>
                  </div>
                  <Icon
                    className="mt-1 size-5 shrink-0 text-slate-400 group-hover:text-orange-700"
                    aria-hidden="true"
                  />
                </div>

                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {card.description}
                </p>

                <ul className="mt-5 space-y-2 border-t border-slate-200 pt-4">
                  {card.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-3 text-sm text-slate-700"
                    >
                      <span className="mt-[0.5rem] size-1 shrink-0 rounded-full bg-orange-600" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-orange-700">
                {card.ctaLabel}
                <ArrowUpRight
                  className="link-arrow size-4"
                  aria-hidden="true"
                />
              </div>
            </Link>
          );
        })}
      </div>
    </DocsLayout>
  );
}
