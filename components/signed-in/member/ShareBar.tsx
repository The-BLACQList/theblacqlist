/**
 * Ticket 421, rule 23: a bar is Ink on the #DDDCE2 track, with a 1px Edge
 * outline (#85838A, 3:1 on white) so the empty part still reads. The bar is
 * drawing only: the value is always written beside it as text.
 */
export function ShareBar({ pct }: { pct: number }) {
  const width = pct > 0 ? Math.min(100, Math.max(pct, 2)) : 0
  return (
    <div
      data-kit="share-bar"
      aria-hidden="true"
      className="h-2 w-full overflow-hidden rounded-full bg-[#DDDCE2] shadow-[inset_0_0_0_1px_#85838A]"
    >
      <div className="h-full rounded-full bg-ink" style={{ width: `${width}%` }} />
    </div>
  )
}
