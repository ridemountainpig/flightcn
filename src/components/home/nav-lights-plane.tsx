/**
 * An airliner seen from above (pointing north) with its lights: steady red
 * on the left wingtip and green on the right, as on every aircraft, a white
 * tail light, a red beacon on the fuselage, and white strobes that double-
 * flash on the wingtips. The body takes `currentColor`.
 */
export function NavLightsPlane({ blinking = true }: { blinking?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="100%"
      height="100%"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="overflow-visible"
      data-blinking={blinking || undefined}
    >
      <path
        d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
        fill="currentColor"
      />
      {/* Navigation lights: port red, starboard green, white tail. */}
      <circle
        cx="2.4"
        cy="15"
        r="2.6"
        fill="var(--color-nav-red)"
        opacity="0.28"
      />
      <circle cx="2.4" cy="15" r="0.95" fill="var(--color-nav-red)" />
      <circle
        cx="20.6"
        cy="15"
        r="2.6"
        fill="var(--color-nav-green)"
        opacity="0.28"
      />
      <circle cx="20.6" cy="15" r="0.95" fill="var(--color-nav-green)" />
      <circle cx="11.5" cy="21.6" r="0.75" fill="#fff" />
      {/* Anti-collision beacon and wingtip strobes. */}
      <circle
        className="nav-beacon"
        cx="11.5"
        cy="11"
        r="0.9"
        fill="var(--color-nav-red)"
      />
      <circle className="nav-strobe" cx="2.4" cy="15" r="2.2" fill="#fff" />
      <circle className="nav-strobe" cx="20.6" cy="15" r="2.2" fill="#fff" />
    </svg>
  );
}
