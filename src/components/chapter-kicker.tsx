/**
 * "02 / 03 · Airport search": the launch video's chapter line, used for the
 * home page's sections in place of the plain kicker.
 */
export function ChapterKicker({
  index,
  total,
  children,
}: {
  index: number;
  total: number;
  children: string;
}) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <p className="flex items-center gap-3 font-mono text-[11px] tracking-[0.18em] text-slate-500 uppercase">
      <span className="text-orange-700">{pad(index)}</span>
      <span aria-hidden="true">/ {pad(total)}</span>
      <span aria-hidden="true">·</span>
      <span className="text-orange-700">{children}</span>
    </p>
  );
}
