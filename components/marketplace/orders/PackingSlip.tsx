// Ticket 227, moved here in Shop round 2 (2d) so one slip and a batch of To
// Ship slips print the same way. No prices: the slip goes in the box.

export interface SlipItem {
  id: string
  title: string
  variant_label: string | null
  quantity: number
  product_kind: string
}

export interface SlipProps {
  shopName: string
  publicRef: string
  placed: string
  shipBy: string | null
  shipTo: { name: string; lines: string[] } | null
  items: SlipItem[]
}

// Look A, Plain Slip (founder pick 2026-12-18, piece 4): black on white and
// light on ink. The shop leads; The BLACQList sits small at the foot.
const DT = 'font-headline text-[10.5px] font-medium uppercase tracking-[0.14em] text-charcoal'
const TH = 'pb-2 font-headline text-[10.5px] font-medium uppercase tracking-[0.14em] text-charcoal'

export function PackingSlip({ shopName, publicRef, placed, shipBy, shipTo, items }: SlipProps) {
  return (
    <section className="flex flex-col text-brand-black print:min-h-[9in]" data-testid="packing-slip-one">
      <div className="grid gap-2 border-b border-brand-black pb-5">
        <p className="font-headline text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal">Packing Slip</p>
        <h1 className="font-headline text-[26px] font-medium leading-tight sm:text-[34px] print:text-[34px]">{shopName}</h1>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 py-4 font-body text-sm tabular-nums sm:grid-cols-[repeat(4,auto)] sm:justify-start sm:py-[22px] print:grid-cols-[repeat(4,auto)] print:justify-start print:py-[22px]">
        <div className="mb-2.5">
          <dt className={DT}>Order</dt>
          <dd className="mt-1 font-semibold">{publicRef}</dd>
        </div>
        <div className="mb-2.5">
          <dt className={DT}>Placed</dt>
          <dd className="mt-1">{placed}</dd>
        </div>
        {shipBy && (
          <div className="mb-2.5">
            <dt className={DT}>Ship By</dt>
            <dd className="mt-1">{shipBy}</dd>
          </div>
        )}
        {shipTo && (
          <div className="mb-2.5">
            <dt className={DT}>Ship To</dt>
            <dd className="mt-1">
              <p>{shipTo.name}</p>
              {shipTo.lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </dd>
          </div>
        )}
      </dl>

      <table className="w-full border-collapse font-body text-sm">
        <thead>
          <tr className="border-b border-brand-black text-left">
            <th className={TH}>Item</th>
            <th className={`${TH} w-14 text-right`}>Qty</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className="border-b border-charcoal/15">
              <td className="py-3">
                {i.title}
                {i.variant_label && <span className="text-charcoal"> · {i.variant_label}</span>}
                {i.product_kind === 'digital' && <span className="text-charcoal"> · Digital</span>}
              </td>
              <td className="py-3 text-right tabular-nums">{i.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-7 max-w-[52ch] font-body text-[13.5px] text-charcoal">
        Thank you for shopping with {shopName}. Questions about this order? Reply to your order email.
      </p>

      <p className="mt-auto pt-10 font-body text-[11px] text-charcoal" data-testid="slip-sold-on">
        Sold on <span className="font-headline font-medium tracking-[0.02em] text-brand-black">The BLACQList</span>
      </p>
    </section>
  )
}

/** "December 15, 2026" in Eastern time. */
export const slipDate = (at: string | null) =>
  at
    ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' }).format(
        new Date(at)
      )
    : ''
