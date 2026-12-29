import type { CSSProperties, ReactNode } from "react";

/** Seen from above, nose to the right, around its own middle. */
export const PLANE =
  "M9 0c0-.9-1.2-1.4-2.6-1.4H3L-1.6-8h-1.8l2 6.6H-5L-6.8-3.6h-1.4l1 3.6-1 3.6h1.4L-5 1.4h3.6l-2 6.6h1.8L3 1.4h3.4C7.8 1.4 9 .9 9 0Z";

/** A route with a plane part of the way along; it flies on when hovered. */
function Flight({ path, scale = 1 }: { path: string; scale?: number }) {
  return (
    <>
      <path className="use-route" d={path} />
      <g
        className="use-plane"
        style={{ offsetPath: `path("${path}")` } as CSSProperties}
      >
        <path d={PLANE} transform={`scale(${scale})`} />
      </g>
    </>
  );
}

const TRACK = "M18 74Q74 4 146 40";
const REDEYE = "M20 66Q82 18 142 58";
const HEADWIND = "M146 62Q84 26 16 58";

/** Every picture is a 160 × 92 view out over the same planet. */
const USES: readonly {
  href: string;
  name: string;
  id: string;
  art: ReactNode;
}[] = [
  {
    href: "#ride",
    name: "Flight tracker",
    id: "track",
    art: (
      <>
        <path
          className="use-land"
          d="M-4-4h62c2 9-7 12-10 19-4 9-13 7-19 14-7 8-4 17-14 21-7 3-13 0-19 2ZM96 96c1-11 9-13 12-22 4-10 15-9 24-13 10-4 18-12 32-11v46Z"
        />
        <path
          className="use-grid"
          d="M0 31h160M0 62h160M40 0v92M80 0v92M120 0v92"
        />
        <Flight path={TRACK} />
        <circle className="use-stop" cx="18" cy="74" r="4" />
        <circle className="use-stop" cx="146" cy="40" r="4" />
      </>
    ),
  },
  {
    href: "#night",
    name: "Red-eye map",
    id: "night",
    art: (
      <>
        <defs>
          <linearGradient id="use-dusk">
            <stop offset="0" stopColor="#0d1730" />
            <stop offset=".52" stopColor="#223665" />
            <stop offset=".74" stopColor="#a4606c" />
            <stop offset=".86" stopColor="#f4a86a" />
            <stop offset="1" stopColor="#cfe0ee" />
          </linearGradient>
        </defs>
        <path fill="url(#use-dusk)" d="M0 0h160v92H0z" />
        <path
          className="use-lights"
          d="M14 30h0M22 38h0M27 27h0M35 44h0M44 34h0M38 76h0M50 80h0M58 72h0M66 82h0M74 20h0M83 15h0M80 74h0M12 84h0"
        />
        <Flight path={REDEYE} />
        <circle className="use-stop" cx="20" cy="66" r="4" />
        <circle className="use-stop" cx="142" cy="58" r="4" />
      </>
    ),
  },
  {
    href: "#wind",
    name: "Jet stream map",
    id: "wind",
    art: (
      <>
        <path className="use-jet" d="M-10 40C26 8 56 14 84 38s52 26 86-4" />
        <path
          className="use-wind"
          d="M-10 16C24-6 56-4 86 14s50 18 84-6M-10 28C26-2 56 2 85 26s52 24 85-4M-10 40C26 8 56 14 84 38s52 26 86-4M-10 52C26 20 56 26 84 50s52 26 86-4M-10 66C26 38 56 42 84 64s52 24 86-2M-10 82C26 60 56 62 84 80s52 18 86-2"
        />
        <Flight path={HEADWIND} />
      </>
    ),
  },
  {
    href: "#showcase",
    name: "All examples",
    id: "all",
    art: (
      <>
        <g className="use-tiles">
          <rect x="10" y="10" width="66" height="34" rx="5" />
          <rect x="84" y="10" width="66" height="34" rx="5" />
          <rect x="10" y="52" width="66" height="34" rx="5" />
          <rect x="84" y="52" width="66" height="34" rx="5" />
        </g>
        <path
          className="use-route"
          d="M18 37q24-28 50-8M117 27 94 18M117 27l24-10M117 27 97 38M117 27l20 10"
        />
        <g className="use-marks">
          <circle cx="18" cy="37" r="2.5" />
          <circle cx="68" cy="29" r="2.5" />
          <circle cx="117" cy="27" r="3.5" />
          <circle cx="94" cy="18" r="2" />
          <circle cx="141" cy="17" r="2" />
          <circle cx="97" cy="38" r="2" />
          <circle cx="137" cy="37" r="2" />
          <circle cx="54" cy="61" r="2.5" />
        </g>
        <circle className="use-globe" cx="43" cy="69" r="10" />
        <ellipse
          className="use-route"
          cx="43"
          cy="69"
          rx="20"
          ry="7"
          transform="rotate(-24 43 69)"
        />
        <path
          className="use-range"
          d="M117 57a12 12 0 1 1 0 24 12 12 0 1 1 0-24M117 63a6 6 0 1 1 0 12 6 6 0 1 1 0-12"
        />
        <path
          d={PLANE}
          className="use-mark"
          transform="translate(117 69) rotate(-40) scale(.62)"
        />
      </>
    ),
  },
];

/** Pictured links from the first screen to what each section builds. */
export function HomeUses() {
  return (
    <nav className="home-uses" aria-labelledby="home-uses">
      <h2 id="home-uses">See what you can build</h2>
      <div>
        {USES.map(({ href, name, id, art }) => (
          <a key={id} className="home-use pressable" data-use={id} href={href}>
            <svg
              viewBox="0 0 160 92"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
            >
              {art}
            </svg>
            <span>{name}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
