/** Ticket 430: how much of Shop Setup is done, as Finish Your Page draws it. */
export function SetupProgress({
  label,
  done,
  total,
}: {
  label: string
  done: number
  total: number
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className="h-2.5 overflow-hidden rounded-full border border-[#85838A] bg-[#DDDCE2]"
    >
      <div
        className="h-full rounded-full bg-ink"
        style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }}
      />
    </div>
  )
}
