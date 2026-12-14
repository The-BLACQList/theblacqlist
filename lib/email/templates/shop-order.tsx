import { Section, Text } from '@react-email/components'

import { Box, P, ShopSellerLayout } from './shop-seller'

// Ticket 226. The emails a paid order sends: the shopper's receipt, one new
// order note per shop, and the admin alert when an order is held for a
// person to look at. Previews on /admin/email-preview.

const SITE = 'https://theblacqlist.com'

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

export interface OrderEmailItem {
  title: string
  variantLabel: string | null
  quantity: number
  lineCents: number
  productKind: 'physical' | 'digital'
}

function ItemRows({ items }: { items: OrderEmailItem[] }) {
  return (
    <>
      {items.map((i, n) => (
        <Text key={n} style={row}>
          {i.quantity} × {i.title}
          {i.variantLabel ? ` (${i.variantLabel})` : ''}
          {i.productKind === 'digital' ? ', Digital' : ''}: {money(i.lineCents)}
        </Text>
      ))}
    </>
  )
}

// ─── Shopper ─────────────────────────────────────────────────────────────────

export const orderPlacedSubject = (publicRef: string) => `Thanks for Your Order ${publicRef}`

export interface OrderEmailShop {
  name: string
  items: OrderEmailItem[]
  shippingCents: number
  /** "Tuesday, December 16", or null for a digital-only shop. */
  shipBy: string | null
}

export function OrderPlacedEmail({
  publicRef,
  shops,
  itemsCents,
  shippingCents,
  taxCents,
  totalCents,
  orderUrl,
}: {
  publicRef: string
  shops: OrderEmailShop[]
  itemsCents: number
  shippingCents: number
  taxCents: number
  totalCents: number
  orderUrl: string
}) {
  const hasDigital = shops.some((s) => s.items.some((i) => i.productKind === 'digital'))
  return (
    <ShopSellerLayout
      preview={`Order ${publicRef}: ${money(totalCents)}. Each shop ships its own part.`}
      eyebrow="Order Placed"
      heading={`Thanks for your order, ${publicRef}.`}
      buttonLabel="View Your Order"
      buttonUrl={orderUrl}
    >
      <P>
        Your payment went through. Each shop gets its own part of your order and ships it to you. The charge on your
        statement reads BLACQLIST* SHOP.
      </P>
      {shops.map((s) => (
        <Section key={s.name} style={shopBox}>
          <Text style={shopName}>{s.name}</Text>
          <ItemRows items={s.items} />
          {s.shippingCents > 0 && <Text style={row}>Shipping: {money(s.shippingCents)}</Text>}
          <Text style={note}>{s.shipBy ? `Ships by ${s.shipBy}` : 'Digital: Ready'}</Text>
        </Section>
      ))}
      <Box label="Your Total">
        Items {money(itemsCents)} · Shipping {money(shippingCents)} · Tax {money(taxCents)} · Total {money(totalCents)}
      </Box>
      {hasDigital && (
        <P>Your digital items are on your order page. Once you download a file, it can&apos;t be refunded unless it is defective or not as described.</P>
      )}
    </ShopSellerLayout>
  )
}

// ─── Seller ──────────────────────────────────────────────────────────────────

export const newOrderSubject = (publicRef: string) => `New Order ${publicRef}`

export function SellerNewOrderEmail({
  shopName,
  publicRef,
  items,
  shippingCents,
  shipTo,
  shipBy,
  siteUrl = SITE,
}: {
  shopName: string
  publicRef: string
  items: OrderEmailItem[]
  shippingCents: number
  /** Name and address lines, or null when nothing ships. */
  shipTo: { name: string; lines: string[] } | null
  shipBy: string | null
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={shipBy ? `${shopName} has a new order. Ship it by ${shipBy}.` : `${shopName} has a new digital order.`}
      eyebrow="New Order"
      heading={`${shopName} has a new order.`}
      buttonLabel="Open Your Shop"
      buttonUrl={`${siteUrl}/dashboard/sell`}
    >
      <P>A shopper paid for order {publicRef}. Here is your part of it.</P>
      <Section style={shopBox}>
        <ItemRows items={items} />
        {shippingCents > 0 && <Text style={row}>Shipping Paid: {money(shippingCents)}</Text>}
      </Section>
      {shipTo && (
        <Box label="Ship To">
          {[shipTo.name, ...shipTo.lines].map((line, n) => (
            <span key={n}>
              {line}
              <br />
            </span>
          ))}
        </Box>
      )}
      {shipBy ? (
        <P>Please ship by {shipBy} and add the tracking number when you mark it shipped. Your payout starts when it ships.</P>
      ) : (
        <P>The shopper can download your digital items now. Your payout starts a few days after the order.</P>
      )}
    </ShopSellerLayout>
  )
}

// ─── Admin ───────────────────────────────────────────────────────────────────

export const orderHeldSubject = (publicRef: string) => `Order ${publicRef} Is Held for Review`

export function OrderHeldEmail({ publicRef, reason, orderId }: { publicRef: string; reason: string; orderId: string }) {
  return (
    <ShopSellerLayout
      preview={`Order ${publicRef} was paid but held: ${reason}`}
      eyebrow="Admin Alert"
      heading={`Order ${publicRef} is held.`}
      buttonLabel="Open the Admin"
      buttonUrl={`${SITE}/admin`}
    >
      <P>The payment went through, but the order did not match what we expected. Its seller payouts are frozen until someone looks.</P>
      <Box label="Reason">{reason}</Box>
      <Box label="Order Id">{orderId}</Box>
    </ShopSellerLayout>
  )
}

// Ticket 228. Admin alerts that are not a held order: a refund that needs a
// hand, or a help request the shop did not answer in time.

export type AdminAlertKind = 'case' | 'general'

export const orderAlertSubject = (publicRef: string) => `Order ${publicRef} Needs a Look`
export const caseReadySubject = (publicRef: string) => `A Help Request on Order ${publicRef} Is Ready to Decide`

export function OrderAlertEmail({
  publicRef,
  reason,
  orderId,
  kind,
}: {
  publicRef: string
  reason: string
  orderId: string
  kind: AdminAlertKind
}) {
  const isCase = kind === 'case'
  return (
    <ShopSellerLayout
      preview={isCase ? `A help request on order ${publicRef} is ready to decide` : `Order ${publicRef} needs a look: ${reason}`}
      eyebrow="Admin Alert"
      heading={isCase ? `Help Request on Order ${publicRef}` : `Order ${publicRef} Needs a Look`}
      buttonLabel={isCase ? 'Open Shop Cases' : 'Open the Admin'}
      buttonUrl={isCase ? `${SITE}/admin/marketplace/cases` : `${SITE}/admin`}
    >
      <P>
        {isCase
          ? 'The shopper asked for help and the shop did not answer in time. It is waiting for a decision in Shop Cases.'
          : 'Something on this order needs a person to check it.'}
      </P>
      <Box label="Reason">{reason}</Box>
      <Box label="Order Id">{orderId}</Box>
    </ShopSellerLayout>
  )
}

// Digital file scan (20270106). A seller's download file that did not pass
// the scan, or that the scanner could not check after 5 tries.

export type FileCheckAlertKind = 'flagged' | 'stuck'

export const fileCheckAlertSubject = (kind: FileCheckAlertKind) =>
  kind === 'flagged' ? 'A Download File Did Not Pass the Safety Check' : 'A Download File Could Not Be Checked'

export function FileCheckAlertEmail({
  kind,
  filename,
  fileId,
  productId,
  reason,
}: {
  kind: FileCheckAlertKind
  filename: string
  fileId: string
  productId: string
  reason: string
}) {
  const flagged = kind === 'flagged'
  return (
    <ShopSellerLayout
      preview={flagged ? `${filename} did not pass the safety check` : `${filename} could not be checked`}
      eyebrow="Admin Alert"
      heading={flagged ? 'A File Did Not Pass the Safety Check' : 'A File Could Not Be Checked'}
      buttonLabel="Open the Admin"
      buttonUrl={`${SITE}/admin`}
    >
      <P>
        {flagged
          ? 'The scanner found something in a seller download file. Buyers no longer get it, and past buyers can no longer download it. The seller sees it marked in their editor.'
          : 'The scanner gave no answer after 5 tries. Until a person looks, buyers do not get this file.'}
      </P>
      <Box label="File">{filename}</Box>
      <Box label="Reason">{reason}</Box>
      <Box label="File Id">{fileId}</Box>
      <Box label="Product Id">{productId}</Box>
    </ShopSellerLayout>
  )
}

const shopBox: React.CSSProperties = {
  border: '1px solid #ECEAE6',
  borderRadius: '6px',
  margin: '0 0 16px',
  padding: '12px 16px',
}
const shopName: React.CSSProperties = { color: '#000000', fontSize: '15px', fontWeight: '700', margin: '0 0 6px' }
const row: React.CSSProperties = { color: '#595758', fontSize: '14px', lineHeight: '1.5', margin: '0 0 2px' }
const note: React.CSSProperties = { color: '#9B9B9B', fontSize: '13px', margin: '6px 0 0' }
