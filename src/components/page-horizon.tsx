/**
 * A full-bleed strip of Earth's limb behind a page title, as in the launch
 * video: Black Marble city lights under a thin atmosphere at night, a pale
 * globe by day. Both are stills rendered from the site's own globe style, so
 * no map has to boot for a header. Place inside a `relative isolate` block;
 * the strip bleeds to the viewport edges and fades into the page below.
 */
export function PageHorizon() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-[calc(50%-50vw)] -bottom-28 -z-10 h-[340px] [mask-image:linear-gradient(to_bottom,black_55%,transparent)] sm:-bottom-36 sm:h-[460px]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative still, no layout to optimise */}
      <img
        src="/images/horizon-day.webp"
        alt=""
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover object-[50%_42%] dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative still, no layout to optimise */}
      <img
        src="/images/horizon-night.webp"
        alt=""
        loading="lazy"
        decoding="async"
        className="hidden h-full w-full object-cover object-[50%_42%] dark:block"
      />
    </div>
  );
}
