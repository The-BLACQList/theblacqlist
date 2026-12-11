import { disclosureAddress, type SellerDisclosure } from '@/lib/marketplace/inform'

// Ticket 224: the INFORM Consumers Act block on a product page, for a seller
// with $20,000 or more in Shop sales in a year. marketplace_seller_disclosure
// already applied the two exceptions (home address: state and country only;
// personal phone: email only), so this shows what it gets.

export function SellerDisclosureBlock({ disclosure }: { disclosure: SellerDisclosure }) {
  const address = disclosureAddress(disclosure)
  return (
    <section
      aria-labelledby="seller-details-heading"
      className="space-y-1 border-t border-charcoal/10 pt-2"
      data-testid="seller-disclosure"
    >
      <h2 id="seller-details-heading" className="font-subhead text-xs font-semibold text-charcoal">
        Seller Details
      </h2>
      <p className="font-body text-xs text-charcoal-soft">{disclosure.name}</p>
      {address.length > 0 && <p className="font-body text-xs text-charcoal-soft">{address.join(', ')}</p>}
      {disclosure.phone && <p className="font-body text-xs text-charcoal-soft">{disclosure.phone}</p>}
      {disclosure.email && (
        <p className="font-body text-xs text-charcoal-soft">
          <a href={`mailto:${disclosure.email}`} className="underline">
            {disclosure.email}
          </a>
        </p>
      )}
    </section>
  )
}
