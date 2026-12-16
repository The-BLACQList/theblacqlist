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

export function PackingSlip({ shopName, publicRef, placed, shipBy, shipTo, items }: SlipProps) {
  return (
    <section className="text-brand-black" data-testid="packing-slip-one">
      <div>
        <p className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal">Packing Slip</p>
        <h1 className="font-headline text-2xl">{shopName}</h1>
        <p className="font-body text-sm text-charcoal">Sold on The BLACQList</p>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-4 font-body text-sm">
        <div>
          <dt className="font-subhead text-xs font-semibold text-charcoal">Order</dt>
          <dd className="font-semibold">{publicRef}</dd>
        </div>
        <div>
          <dt className="font-subhead text-xs font-semibold text-charcoal">Placed</dt>
          <dd>{placed}</dd>
        </div>
        {shipBy && (
          <div>
            <dt className="font-subhead text-xs font-semibold text-charcoal">Ship By</dt>
            <dd>{shipBy}</dd>
          </div>
        )}
        {shipTo && (
          <div>
            <dt className="font-subhead text-xs font-semibold text-charcoal">Ship To</dt>
            <dd>
              <p>{shipTo.name}</p>
              {shipTo.lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </dd>
          </div>
        )}
      </dl>

      <table className="mt-8 w-full border-collapse font-body text-sm">
        <thead>
          <tr className="border-b border-charcoal/30 text-left">
            <th className="py-2 font-subhead text-xs font-semibold text-charcoal">Item</th>
            <th className="py-2 text-right font-subhead text-xs font-semibold text-charcoal">Qty</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className="border-b border-charcoal/10">
              <td className="py-2">
                {i.title}
                {i.variant_label && <span className="text-charcoal"> · {i.variant_label}</span>}
                {i.product_kind === 'digital' && <span className="text-charcoal"> · Digital</span>}
              </td>
              <td className="py-2 text-right">{i.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-8 font-body text-sm text-charcoal">
        Thank you for shopping with {shopName}. Questions about this order? Reply to your order email.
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
