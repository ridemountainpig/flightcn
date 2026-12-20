"use client";

import { useState } from "react";

import { AirportSearchSection } from "@/components/home/airport-search-section";
import {
  ExploreSection,
  TakeoffSection,
} from "@/components/home/explore-section";
import { HeroSection } from "@/components/home/hero-section";
import { ShowcaseSection } from "@/components/home/showcase-section";
import type { ProductKey } from "@/components/product-switcher";

export function HomeExperience() {
  const [product, setProduct] = useState<ProductKey>("flight");

  return (
    <>
      <HeroSection />
      <ShowcaseSection product={product} onProductChange={setProduct} />
      {product === "flight" ? <AirportSearchSection /> : null}
      <ExploreSection />
      <TakeoffSection />
    </>
  );
}
