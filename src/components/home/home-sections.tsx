"use client";

import { useState } from "react";

import type { ProductKey } from "@/components/product-switcher";

import { AirportSearchSection } from "./airport-search-section";
import { ExploreSection, TakeoffSection } from "./explore-section";
import { ShowcaseSection } from "./showcase-section";

/** What follows the globe: examples with code, airports and where to go. */
export function HomeSections() {
  const [product, setProduct] = useState<ProductKey>("flight");
  return (
    <>
      <ShowcaseSection product={product} onProductChange={setProduct} />
      {product === "flight" ? <AirportSearchSection /> : null}
      <ExploreSection />
      <TakeoffSection />
    </>
  );
}
