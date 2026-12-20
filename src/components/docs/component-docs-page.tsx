import Link from "next/link";

import {
  ProductSwitcherLinks,
  type ProductKey,
} from "@/components/product-switcher";

import { ComponentDocSection } from "./component-doc-section";
import { DocsLayout, DocsPageHeader } from "./docs-layout";
import {
  componentDocs,
  satelliteComponentDocs,
  type ComponentDoc,
} from "./component-docs-config";

type DocsCopy = {
  eyebrow: string;
  title: string;
  description: string;
  sidebarLabel: string;
  installHref: string;
  installLabel: string;
  crossLinkHref: string;
  crossLinkLabel: string;
  crossLinkPrefix: string;
};

const DOCS_COPY: Record<ProductKey, DocsCopy> = {
  flight: {
    eyebrow: "Developer Docs",
    title: "Flight components.",
    description:
      "Browse route, tracking, network, range, trail, and traffic-flow APIs, then preview every component on a live map before adding it to your project.",
    sidebarLabel: "Components",
    installHref: "/docs/install/flight",
    installLabel: "flight install guide",
    crossLinkHref: "/docs/satellite",
    crossLinkLabel: "satellite docs",
    crossLinkPrefix: "Looking for orbital overlays instead? See the",
  },
  satellite: {
    eyebrow: "Developer Docs",
    title: "Satellite components.",
    description:
      "Explore the dedicated `SatelliteOrbit` and `SatelliteOrbits` APIs with a full globe playground, custom SVG icon support, and orbital styling controls.",
    sidebarLabel: "Satellite",
    installHref: "/docs/install/satellite",
    installLabel: "satellite install guide",
    crossLinkHref: "/docs/flight",
    crossLinkLabel: "flight docs",
    crossLinkPrefix: "Need the flight route APIs too? See the",
  },
};

const DOCS_HREFS: Record<ProductKey, string> = {
  flight: "/docs/flight",
  satellite: "/docs/satellite",
};

export function ComponentDocsPage({ product }: { product: ProductKey }) {
  const components: readonly ComponentDoc[] =
    product === "satellite" ? satelliteComponentDocs : componentDocs;
  const copy = DOCS_COPY[product];

  return (
    <DocsLayout>
      <DocsPageHeader
        crumb={product === "satellite" ? "Satellite" : "Flight"}
        title={copy.title}
        description={
          <>
            <p>{copy.description}</p>
            <p className="mt-3 text-sm text-slate-500">
              New here? Start with the{" "}
              <Link
                href={copy.installHref}
                className="font-medium text-orange-700 hover:text-orange-800"
              >
                {copy.installLabel}
              </Link>
              . {copy.crossLinkPrefix}{" "}
              <Link
                href={copy.crossLinkHref}
                className="font-medium text-orange-700 hover:text-orange-800"
              >
                {copy.crossLinkLabel}
              </Link>
              .
            </p>
          </>
        }
      >
        <div className="mt-6">
          <ProductSwitcherLinks value={product} hrefs={DOCS_HREFS} />
        </div>
      </DocsPageHeader>

      <div className="mt-8 space-y-8">
        {components.map((component) => (
          <ComponentDocSection key={component.id} component={component} />
        ))}
      </div>
    </DocsLayout>
  );
}
