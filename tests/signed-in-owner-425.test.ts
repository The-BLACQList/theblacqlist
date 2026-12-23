// =============================================================================
// Ticket 425 (Signed-In Refresh): Owner Messages, Receipts, Products, Services
// =============================================================================
// vitest runs in node, so views render
// to static markup; the walk kit covers submit, focus and the disclosure.
// =============================================================================

import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/owner/rejectReceipt', () => ({ ownerRejectReceiptAction: vi.fn() }))
vi.mock('@/lib/actions/owner/verifyReceipt', () => ({ ownerVerifyReceiptAction: vi.fn() }))
vi.mock('@/lib/actions/messaging/savedReplies', () => ({ createSavedReplyAction: vi.fn() }))
vi.mock('@/lib/actions/messaging/sendMessage', () => ({ sendMessageAction: vi.fn() }))
vi.mock('@/lib/actions/storage/getReceiptSignedUrl', () => ({ getReceiptSignedUrlAction: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/dashboard',
}))

import { Composer } from '@/components/signed-in/inbox/Composer'
import {
  OwnerMessagesView,
  ownerInboxHref,
  ownerTabLabel,
} from '@/components/signed-in/inbox/OwnerMessagesView'
import {
  AllowanceLine,
  CatalogEditorFrame,
  NoPagesYet,
} from '@/components/signed-in/owner/CatalogEditorFrame'
import { errorWords } from '@/components/signed-in/owner/CatalogEditorParts'
import { listPrice } from '@/components/signed-in/owner/catalogWords'
import { CatalogListView, type CatalogRow } from '@/components/signed-in/owner/CatalogListView'
import { OwnerReceiptList } from '@/components/signed-in/owner/OwnerReceiptList'
import { ProductEditor } from '@/components/signed-in/owner/ProductEditor'
import { ServiceEditor } from '@/components/signed-in/owner/ServiceEditor'

const read = (p: string) => readFileSync(p, 'utf8')

// On the Shop's branch the product pages are the Shop's own (221, 222); ticket
// 430 moves those onto the kit, and its test covers them.
const PAGES: [string, RegExp][] = [
  ['app/dashboard/messages/page.tsx', /<OwnerMessagesView/],
  ['app/dashboard/messages/[conversationId]/page.tsx', /<OwnerMessagesView/],
  ['app/dashboard/receipts/page.tsx', /<OwnerReceiptsView/],
  ['app/dashboard/services/page.tsx', /<CatalogListView/],
  ['app/dashboard/services/new/page.tsx', /<ServiceEditor/],
  ['app/dashboard/services/[serviceId]/edit/page.tsx', /<ServiceEditor/],
]

const NEW_FILES = [
  'components/signed-in/inbox/OwnerMessagesView.tsx',
  'components/signed-in/inbox/Composer.tsx',
  'components/signed-in/owner/OwnerReceiptList.tsx',
  'components/signed-in/owner/OwnerReceiptsView.tsx',
  'components/signed-in/owner/CatalogListView.tsx',
  'components/signed-in/owner/CatalogEditorFrame.tsx',
  'components/signed-in/owner/CatalogEditorParts.tsx',
  'components/signed-in/owner/ProductEditor.tsx',
  'components/signed-in/owner/ServiceEditor.tsx',
]

describe('every page', () => {
  it.each(PAGES)('%s draws its view', (file, view) => {
    expect(read(file)).toMatch(view)
  })

  it('the edit page still answers 404 before the editor', () => {
    const src = read('app/dashboard/services/[serviceId]/edit/page.tsx')
    expect(src).toContain('notFound()')
    expect(src.lastIndexOf('notFound()')).toBeLessThan(src.search(/<ServiceEditor/))
  })
})

describe('new files follow the canon', () => {
  it.each(NEW_FILES)('%s has no gold, em dash, bare BLACQList or text under 12px', (f) => {
    const src = read(f)
    expect(src).not.toMatch(/amber-gold|light-gold/)
    expect(src).not.toContain('\u2014')
    expect(src).not.toMatch(/(?<!The\s+)BLACQList/)
    expect(src).not.toMatch(/text-xs|text-\[(\d|1[01])px\]/)
  })
})

describe('Messages', () => {
  const inbox: ComponentProps<typeof OwnerMessagesView>['inbox'] = {
    items: [],
    pages: [{ id: 'p1', name: 'Sweet Hands Bakery', messagingEnabled: false }],
    tabs: ['customers', 'jobs'],
    unread: { customers: 0, jobs: 120, events: 0, businesses: 0 },
  }

  it('puts the unread count in words, never a bare 0', () => {
    expect(ownerTabLabel('customers', 0)).toBe('Customers')
    expect(ownerTabLabel('jobs', 3)).toBe('Job Applicants \u00b7 3 New')
    expect(ownerTabLabel('jobs', 120)).toBe('Job Applicants \u00b7 99+ New')
  })

  it('keeps the tab and page in the link', () => {
    expect(ownerInboxHref('customers', null)).toBe('/dashboard/messages')
    expect(ownerInboxHref('jobs', 'p1')).toBe('/dashboard/messages?tab=jobs&listing=p1')
  })

  it('says the inbox is off, with the way to turn it on', () => {
    const html = renderToStaticMarkup(createElement(OwnerMessagesView, { inbox, tab: 'customers' }))
    expect(html).toContain('Your inbox is off. Turn it on in Inbox Settings')
    expect(html).toContain('href="/dashboard/messages/settings"')
    expect(html.match(/<h1/g)).toHaveLength(1)
  })

  it('a member reply box has no quick replies; an owner one never submits from a chip', () => {
    const member = renderToStaticMarkup(createElement(Composer, { conversationId: 'c1' }))
    expect(member).not.toContain('Quick Replies')
    expect(member).not.toContain('Save as Reply')
    const owner = renderToStaticMarkup(
      createElement(Composer, {
        conversationId: 'c1',
        replies: {
          kind: 'customer',
          quick: [{ id: 'q1', label: 'Our Hours', text: 'We open at 9.' }],
          saved: [],
        },
      } as unknown as ComponentProps<typeof Composer>)
    )
    expect(owner).toMatch(/<button type="button"[^>]*title="We open at 9\."/)
    expect(owner.indexOf('Our Hours')).toBeLessThan(owner.indexOf('<form'))
  })
})

describe('Receipts', () => {
  const receipt = {
    id: 'r1',
    buyer: 'Jasmine R.',
    listingId: 'p1',
    listingName: 'Sweet Hands Bakery',
    amountCents: 3850,
    purchaseDate: '2026-12-14',
    filePath: 'x.jpg',
    hasFile: true,
    joinsMap: false,
  } as unknown as ComponentProps<typeof OwnerReceiptList>['receipts'][number]

  it('names every action for its receipt', () => {
    const html = renderToStaticMarkup(createElement(OwnerReceiptList, { receipts: [receipt] }))
    for (const a of ['View Receipt', 'Approve', 'Not Ours']) {
      expect(html).toContain(`aria-label="${a}, Jasmine R. at Sweet Hands Bakery"`)
    }
    expect(html).toContain('$38.50')
  })

  it('writes the photo alt as whose receipt, how much and when (T20)', () => {
    expect(read('components/signed-in/owner/OwnerReceiptList.tsx')).toContain(
      'alt={`Receipt from ${receipt.listingName}, ${amount}, ${purchased}`}'
    )
  })

  it('says when nothing waits', () => {
    expect(renderToStaticMarkup(createElement(OwnerReceiptList, { receipts: [] }))).toContain(
      'No Receipts Waiting'
    )
  })
})

describe('Products and Services lists', () => {
  const row: CatalogRow = {
    id: 's1',
    name: 'Silk Press',
    slug: 'silk-press',
    status: 'draft',
    listingName: 'Crown Studio',
    price: null,
    delivery: 'In Person',
    hidden: false,
  }
  const list = (rows: CatalogRow[], created?: string) =>
    renderToStaticMarkup(
      createElement(CatalogListView, {
        kind: 'service',
        rows,
        created,
        hiddenCount: 0,
        hiddenFootnote: '',
        offerGrowth: false,
      })
    )

  it('shows the status in Title Case, never the stored value', () => {
    const html = list([row])
    expect(html).toMatch(/>Draft</)
    expect(html).not.toMatch(/>draft</)
    expect(html).toContain('aria-label="Edit, Silk Press"')
    expect(html).toContain('Not Set')
  })

  it('offers View only when the public can see it', () => {
    expect(list([row])).not.toContain('/marketplace/services/silk-press')
    expect(list([{ ...row, status: 'active' }])).toContain('/marketplace/services/silk-press')
    const hidden = list([{ ...row, status: 'active', hidden: true }])
    expect(hidden).not.toContain('/marketplace/services/silk-press')
    expect(hidden).toContain('Hidden on Your Page')
  })

  it('says plainly whether a new item is live', () => {
    expect(list([row], 'draft')).toContain('Service Saved as a Draft')
    expect(list([row], 'active')).toContain('Service Published')
    expect(list([])).toContain('Add Your First Service')
  })
})

describe('Add and Edit Product (U14, W04, W05)', () => {
  const pages = [{ id: 'p1', name: 'Sweet Hands Bakery' }]
  const props = {
    action: vi.fn(),
    listings: pages,
    submitLabel: 'Create Product',
  } as unknown as ComponentProps<typeof ProductEditor>
  const html = renderToStaticMarkup(createElement(ProductEditor, props))

  it('sends every field the save actions read, under the same names', () => {
    const names = (src: string) => new Set([...src.matchAll(/\bname="([a-z_]+)"/g)].map((m) => m[1]))
    const now = names(html)
    for (const n of [
      'compare_at_price_cents',
      'cover_image_url',
      'description',
      'external_purchase_url',
      'listing_id',
      'name',
      'price_cents',
      'price_display_text',
      'return_policy_note',
      'shipping_options',
      'status',
      'tags',
    ])
      expect(now, n).toContain(n)
    const service = names(renderToStaticMarkup(createElement(ServiceEditor, props as unknown as ComponentProps<typeof ServiceEditor>)))
    for (const n of [
      'booking_url',
      'cover_image_url',
      'delivery_mode',
      'description',
      'duration_text',
      'listing_id',
      'name',
      'price_display_text',
      'starting_price_cents',
      'status',
    ])
      expect(service, n).toContain(n)
  })

  it('the edit page still answers 404 before the editor', () => {
    const src = read('app/dashboard/services/[serviceId]/edit/page.tsx')
    expect(src).toContain('notFound()')
    expect(src.lastIndexOf('notFound()')).toBeLessThan(src.search(/<ServiceEditor/))
  })

  it('uses Sold By, Optional marks and hints, with no placeholders', () => {
    expect(html).toContain('>Sold By</label>')
    expect(html).toContain('Choose a Page')
    expect(html).toMatch(/for="description"[^>]*>Description<span[^>]*> \u00b7 Optional/)
    expect(html).not.toMatch(/for="name"[^>]*>Name<span/)
    expect(html).toContain('id="price_cents-hint"')
    expect(html).not.toContain('placeholder=')
  })

  it('gives every field a label or legend', () => {
    for (const [, id] of html.matchAll(/<(?:input|select|textarea)[^>]*?\bid="([a-z_]+)"/g)) {
      if (id === 'shipping_options') continue
      expect(html, id).toContain(`for="${id}"`)
    }
    expect(html).toContain('How Shoppers Get It</legend>')
  })

  it('starts with only shipping done, in words', () => {
    expect(html).toContain('1 of 5 done.')
    expect(html.match(/>Missing</g)).toHaveLength(4)
    expect(html.match(/>Done</g)).toHaveLength(1)
  })

  it('keeps More Options closed behind aria-expanded, and still in the form', () => {
    expect(html).toMatch(/aria-expanded="false"[^>]*>More Options/)
    expect(html).toMatch(/hidden=""[\s\S]*name="tags"/)
  })

  it('counts a saved product and offers Archived only when editing', () => {
    const edit = renderToStaticMarkup(
      createElement(ProductEditor, {
        ...props,
        defaultListingId: 'p1',
        defaultValues: {
          product_id: 'x1',
          name: 'Peach Cobbler',
          description: 'Nine inch.',
          price_dollars: '',
          compare_price_dollars: '',
          price_display_text: 'From $25',
          cover_image_url: 'https://example.com/a.jpg',
          tags: '',
          shipping_options: 'pickup',
          return_policy_note: '',
          external_purchase_url: '',
          status: 'draft',
        },
      })
    )
    expect(edit).toContain('5 of 5 done.')
    expect(edit).toContain('name="product_id" value="x1"')
    expect(edit).toContain('>Archived</option>')
    expect(html).not.toContain('Archived')
  })

  it('says the server errors in the words on the form', () => {
    expect(errorWords('Select a listing.')).toBe('Choose the page that sells it.')
    expect(errorWords('Name must be at least 2 characters.')).toBe(
      'Name must be at least 2 characters.'
    )
    const server = read('lib/actions/marketplace/createService.ts')
    for (const m of [
      'Select a listing.',
      'Image URL must start with https://',
      'Booking URL must start with https://',
    ]) {
      expect(server).toContain(m)
      expect(errorWords(m)).not.toBe(m)
    }
  })

  it('refuses a price that is not a number instead of saving none', () => {
    expect(read('components/signed-in/owner/CatalogEditorParts.tsx')).toContain('validity.badInput')
  })
})

describe('the frame around the editors', () => {
  type FrameProps = ComponentProps<typeof CatalogEditorFrame>

  it('is named Add Product, or for the item with its status', () => {
    const add = renderToStaticMarkup(
      createElement(CatalogEditorFrame, { kind: 'product' } as FrameProps, 'x')
    )
    expect(add).toMatch(/<h1[^>]*>Add Product</)
    expect(add).toContain('Back to Products')
    const edit = renderToStaticMarkup(
      createElement(
        CatalogEditorFrame,
        { kind: 'service', item: { name: 'Silk Press', status: 'draft' } } as FrameProps,
        'x'
      )
    )
    expect(edit).toMatch(/<h1[^>]*>Silk Press</)
    expect(edit).toMatch(/>Draft</)
  })

  it('gives the same next step the old notices give', () => {
    expect(renderToStaticMarkup(createElement(NoPagesYet, { kind: 'product' }))).toContain(
      'href="/add-business"'
    )
    const line = (over: object, growthOpen: boolean) =>
      renderToStaticMarkup(
        createElement(AllowanceLine, {
          allowances: [
            {
              listingId: 'p1',
              used: 25,
              limit: 25,
              canAddMore: false,
              tierIncludesStorefront: true,
              ...over,
            },
          ],
          names: { p1: 'Sweet Hands Bakery' },
          kind: 'product',
          growthOpen,
        } as unknown as ComponentProps<typeof AllowanceLine>)
      )
    expect(line({ tierIncludesStorefront: false }, true)).toContain('href="/dashboard/upgrade"')
    expect(line({ tierIncludesStorefront: false }, false)).toContain('for-vendors-waitlist')
    expect(line({}, false)).toContain('Manage Your Products')
    expect(line({ used: 20, canAddMore: true }, false)).toContain(
      '5 of 25 marketplace listings left'
    )
  })
})

describe('425: a refused save keeps what was picked', () => {
  // React resets <form action={fn}> after it runs: Draft fell back to Active, Sold By to nothing.
  it.each([
    'components/signed-in/owner/CatalogEditorParts.tsx',
    'components/signed-in/owner/OwnerReceiptList.tsx',
  ])('%s sends its picked fields through submitKeeping', (path) => {
    expect(read(path)).toMatch(/onSubmit=\{submitKeeping\(/)
    expect(read(path)).not.toMatch(/<form[^>]*action=\{(formAction|reject)\}/)
  })
})

describe('425: list prices', () => {
  it('shows cents only when there are some', () => {
    expect(listPrice(3800)).toBe('$38')
    expect(listPrice(2499)).toBe('$24.99')
    expect(listPrice(120050)).toBe('$1,200.50')
  })
})
