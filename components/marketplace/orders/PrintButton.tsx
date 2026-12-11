'use client'

/** The packing slip's Print button (ticket 227). Hidden on the printout. */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-[44px] items-center rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold print:hidden"
    >
      Print
    </button>
  )
}
