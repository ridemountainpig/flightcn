import Link from "next/link";
import type { ReactNode } from "react";

import { DocsLayout, DocsPageHeader } from "./docs-layout";
import { InstallSnippet } from "./install-snippet";
import {
  installItemByProduct,
  installSteps,
} from "@/components/home/home-config";
import {
  ProductSwitcherLinks,
  type ProductKey,
} from "@/components/product-switcher";
import { ShikiCodeBlock } from "@/components/ui/shiki-code-block";

const INSTALL_HREFS: Record<ProductKey, string> = {
  flight: "/docs/install/flight",
  satellite: "/docs/install/satellite",
};

export function InstallGuide({ product }: { product: ProductKey }) {
  const copy = installSteps[product];
  const installItem = installItemByProduct[product];

  return (
    <DocsLayout>
      <DocsPageHeader
        crumb={`Install ${product}`}
        title={copy.step1Title}
        description={copy.step1Description}
      >
        <div className="mt-6">
          <ProductSwitcherLinks value={product} hrefs={INSTALL_HREFS} />
        </div>
      </DocsPageHeader>

      <ol className="mt-10 max-w-3xl">
        <InstallStep number={1} title="Add the components">
          <InstallSnippet item={installItem} />
        </InstallStep>
        <InstallStep number={2} title="Import them">
          <div className="scrollbar-none code-surface max-w-full overflow-x-auto rounded-xl bg-slate-950 px-4 py-3 text-xs leading-6 text-slate-100">
            <ShikiCodeBlock code={copy.step2ImportCode} />
          </div>
        </InstallStep>
        <InstallStep number={3} title={copy.step3Title} last>
          <div className="scrollbar-none code-surface max-w-full overflow-x-auto rounded-xl bg-slate-950 px-4 py-3 text-xs leading-6 text-slate-100">
            <ShikiCodeBlock code={copy.step3RenderCode} />
          </div>
          <p className="mt-5 text-sm leading-6 text-slate-600">
            The full API is in the
            <Link
              href={copy.docsHref}
              className="ml-1 font-medium text-orange-700 hover:text-orange-800"
            >
              {copy.docsLabel}
            </Link>
            . {copy.crossLinkPrefix}
            <Link
              href={copy.crossLinkHref}
              className="ml-1 font-medium text-orange-700 hover:text-orange-800"
            >
              {copy.crossLinkLabel}
            </Link>
            .
          </p>
        </InstallStep>
      </ol>
    </DocsLayout>
  );
}

/** One numbered step on a rail, like a flight plan's waypoints. */
function InstallStep({
  number,
  title,
  last,
  children,
}: {
  number: number;
  title: string;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-5 pb-10">
      {last ? null : (
        <span
          aria-hidden="true"
          className="absolute top-9 bottom-1 left-4 w-px -translate-x-1/2 bg-slate-200"
        />
      )}
      <span className="flex size-8 items-center justify-center rounded-full border border-slate-200 bg-white font-mono text-xs font-medium text-slate-950">
        {number}
      </span>
      <div className="min-w-0 pt-1">
        <h2 className="text-lg font-medium tracking-[-0.02em] text-slate-950">
          {title}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </li>
  );
}
