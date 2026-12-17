// Ticket 158 (founder pick 5A): the claim-approved email uses the same
// "You manage this page." line as the approved email and the dashboard, and
// invites the owner to post a job only while Jobs is open.

import { describe, expect, it } from 'vitest'
import { render } from '@react-email/components'
import { ClaimApprovedEmail } from '@/lib/email/templates/claim-approved'
import { OWNER_MANAGES_LINE } from '@/lib/listings/ownerLine'

const LISTING = 'Sweet Auburn Bread Company'

describe('ClaimApprovedEmail', () => {
  it('carries the shared owner line', async () => {
    const html = await render(ClaimApprovedEmail({ listingName: LISTING }))
    expect(html).toContain(OWNER_MANAGES_LINE)
  })

  it('leaves out the job invite while Jobs is closed', async () => {
    const html = await render(ClaimApprovedEmail({ listingName: LISTING }))
    expect(html).not.toContain('You can now post a job for it.')
    expect(html).not.toContain('/add-job')
  })

  it('shows the job line and a Post a job button while Jobs is open', async () => {
    const html = await render(
      ClaimApprovedEmail({ listingName: LISTING, siteUrl: 'https://preview.example.com', postJobOpen: true })
    )
    expect(html).toContain('You can now post a job for it.')
    expect(html).toContain('href="https://preview.example.com/add-job"')
  })
})

// Ticket 393: the email leads with filling the page in from the owner's website.
describe('ClaimApprovedEmail leads with the website import', () => {
  const ID = '33333333-3333-4333-8333-333333333333'

  it('opens the import sheet on the claimed page', async () => {
    const html = await render(
      ClaimApprovedEmail({ listingName: LISTING, siteUrl: 'https://preview.example.com', listingId: ID })
    )
    expect(html).toContain(`href="https://preview.example.com/dashboard/pages/${ID}/edit?fill=1"`)
    expect(html).toContain('Fill In My Page')
    expect(html).toContain('Go to My Dashboard')
    expect(html.replace(/<!-- -->/g, '')).toContain(`Your page for ${LISTING} is yours.`)
    expect(html).toMatch(/Paste your website or Linktree and we(&#x27;|’|')ll bring in your hours, phone, about and\s+photos\. You pick what stays\./)
    // Fill comes before the dashboard button.
    expect(html.indexOf('Fill In My Page')).toBeLessThan(html.indexOf('Go to My Dashboard'))
  })

  it('without a page id the dashboard still leads', async () => {
    const html = await render(ClaimApprovedEmail({ listingName: LISTING }))
    expect(html).not.toContain('?fill=1')
    expect(html).toContain('Go to My Dashboard')
  })

  it('the approval sends the new subject and the page id', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('lib/actions/admin/approveClaim.ts', 'utf8')
    expect(src).toContain("subject: 'Your Page Is Yours. Fill It In From Your Website.'")
    expect(src).toContain('listingId: listing.id,')
  })
})
