import type { ProductKey } from "@/components/product-switcher";

import { airports, type AirportInfo } from "@/registry/flight-airports";

export const mapStyles = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
} as const;

export const flightInstallItem = "@flightcn/flight";
export const satelliteInstallItem = "@flightcn/satellite";
export const installItemByProduct: Record<ProductKey, string> = {
  flight: flightInstallItem,
  satellite: satelliteInstallItem,
};

export const allAirports: AirportInfo[] = Object.values(airports);

const FEATURED_AIRPORT_CODES = [
  "TPE",
  "HND",
  "ICN",
  "SIN",
  "HKG",
  "DXB",
  "LHR",
  "LAX",
] as const;

export const featuredAirportsForSearch: AirportInfo[] =
  FEATURED_AIRPORT_CODES.map((code) => airports[code]).filter(
    (a): a is AirportInfo => a != null,
  );

export type InstallStepsCopy = {
  step1Title: string;
  step1Description: string;
  step2ImportCode: string;
  step3Title: string;
  step3RenderCode: string;
  docsHref: string;
  docsLabel: string;
  crossLinkHref: string;
  crossLinkLabel: string;
  crossLinkPrefix: string;
};

export const installSteps: Record<ProductKey, InstallStepsCopy> = {
  flight: {
    step1Title: "Install the flight components",
    step1Description:
      "Use `shadcn add` to pull the flight route components into your current project.",
    step2ImportCode: `import { Map } from "@/components/ui/map";
import { FlightRoute } from "@/components/ui/flight";`,
    step3Title: "Render your first route",
    step3RenderCode: `export default function Demo() {
  return (
    <div className="h-screen w-screen">
      <Map className="h-full w-full" center={[121.5, 25]} zoom={3}>
        <FlightRoute from="TPE" to="LAX" showAirports showLabel />
      </Map>
    </div>
  );
}`,
    docsHref: "/docs/flight",
    docsLabel: "flight docs page",
    crossLinkHref: "/docs/install/satellite",
    crossLinkLabel: "satellite install guide",
    crossLinkPrefix: "Need the orbital overlay instead? See the",
  },
  satellite: {
    step1Title: "Install the satellite component",
    step1Description:
      "Use `shadcn add` to pull the `SatelliteOrbit` component into your current project.",
    step2ImportCode: `import { Map } from "@/components/ui/map";
import { SatelliteOrbit } from "@/components/ui/satellite-orbit";`,
    step3Title: "Render your first orbit",
    step3RenderCode: `export default function Demo() {
  return (
    <div className="h-screen w-screen">
      <Map
        className="h-full w-full"
        projection={{ type: "globe" }}
        center={[8, 16]}
        zoom={1.05}
      >
        <SatelliteOrbit
          inclination={51.6}
          ascendingNode={-28}
          name="ISS"
          showLabel
          animate={{ duration: 12000 }}
        />
      </Map>
    </div>
  );
}`,
    docsHref: "/docs/satellite",
    docsLabel: "satellite docs page",
    crossLinkHref: "/docs/install/flight",
    crossLinkLabel: "flight install guide",
    crossLinkPrefix: "Need the route components instead? See the",
  },
};
