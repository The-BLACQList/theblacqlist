import type { Metadata } from 'next'
import Link from 'next/link'

import { KIT_BOX, KIT_WORDS } from '@/components/admin/refresh/buttons'
import { AdminCount, AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { FACTS, Fact } from '@/components/admin/marketplace/Fact'
import {
  MK_CARD,
  MK_CARD_TITLE,
  MK_LINK,
  MK_META,
  MK_SECTION,
} from '@/components/admin/marketplace/look'
import { FOCUS_RING } from '@/components/account/refresh/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { BrandClaimDecision } from '@/components/admin/directory/BrandClaimDecision'
import { requireAdmin } from '@/lib/admin/guard'
import { BRAND_CLAIM_ROLE_LABEL, declineReasonLabel } from '@/lib/marketplace/brandClaims'
import { createServiceClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Brand Claims' }

const H2 = `${MK_SECTION}`
const SOFT = 'font-subhead text-charcoal'
const WARN = `font-body ${KIT_BOX} ${KIT_WORDS}`

// Ticket 212: people asking to claim a directory brand. Approve writes
// claimed_by, attested_at and attest_version; it refuses a brand that already
// has a different owner. Decline needs a preset reason and leaves the brand
// untouched.

type ClaimRow = {
  id: string
  brand_id: string
  claimant_id: string
  role_at_brand: string
  contact_email: string
  attest_version: string
  attested_at: string
  status: string
  decline_reason: string | null
  reviewed_at: string | null
  created_at: string
  directory_brands: { name: string; slug: string; website_url: string | null; claimed_by: string | null } | null
  claimant: { display_name: string | null } | null
}

const SELECT =
  'id, brand_id, claimant_id, role_at_brand, contact_email, attest_version, attested_at, status, decline_reason, reviewed_at, created_at, ' +
  'directory_brands(name, slug, website_url, claimed_by), ' +
  'claimant:profiles!directory_brand_claims_claimant_id_fkey(display_name)'

const when = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const STATUS_LABEL: Record<string, string> = {
  approved: 'Approved',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
}

export default async function BrandClaimsPage() {
  await requireAdmin()
  const db = createServiceClient()
  const [{ data: pending }, { data: recent }] = await Promise.all([
    db.from('directory_brand_claims').select(SELECT).eq('status', 'pending').order('created_at'),
    db
      .from('directory_brand_claims')
      .select(SELECT)
      .neq('status', 'pending')
      .order('reviewed_at', { ascending: false, nullsFirst: false })
      .limit(25),
  ])
  const open = (pending ?? []) as unknown as ClaimRow[]
  const done = (recent ?? []) as unknown as ClaimRow[]

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Brand Claims"
        sub="People asking to manage a directory brand. Check the email against the brand’s website before you approve."
        back={{ href: '/admin/marketplace/directory', label: 'Brand Directory' }}
      />

      <section className="space-y-3">
        <h2 className={H2}>
          Waiting{open.length === 0 ? null : <AdminCount n={open.length} />}
        </h2>
        {open.length === 0 ? (
          <AdminEmpty
            heading="h3"
            compact
            title="No Claims Waiting"
            body="A claim comes here when someone asks to manage a brand in the directory."
          />
        ) : (
          <ul className="space-y-3">
            {open.map((c) => {
              const brand = c.directory_brands
              const conflict = !!brand?.claimed_by && brand.claimed_by !== c.claimant_id
              return (
                <li
                  key={c.id}
                  className={`border bg-white p-5 space-y-4 ${MK_CARD}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="contents">
                      <Link
                        href={`/admin/marketplace/directory/${c.brand_id}`}
                        className={`hover:text-amber inline-flex min-h-11 items-center underline-offset-4 hover:underline ${MK_CARD_TITLE} ${FOCUS_RING}`}
                      >
                        {brand?.name ?? 'Brand'}
                      </Link>
                    </h3>
                    <span className={MK_META}>
                      Sent {when(c.created_at)}
                    </span>
                  </div>
                  <dl className={FACTS}>
                    <Fact label="Person">{c.claimant?.display_name || 'No name on profile'}</Fact>
                    <Fact label="Role">
                      {BRAND_CLAIM_ROLE_LABEL[c.role_at_brand] ?? c.role_at_brand}
                    </Fact>
                    <Fact label="Email" wrap="break-all">
                      {c.contact_email}
                    </Fact>
                    <Fact label="Brand Website" wrap="break-all">
                      {brand?.website_url ? (
                        <a
                          href={brand.website_url}
                          target="_blank"
                          rel="noreferrer"
                          className={MK_LINK}
                        >
                          {brand.website_url}
                        </a>
                      ) : (
                        'None on file'
                      )}
                    </Fact>
                    <Fact label="Agreed to the Claim Terms">
                      {`${when(c.attested_at)} · Version ${c.attest_version}`}
                    </Fact>
                  </dl>
                  {conflict && (
                    <p className={WARN}>
                      This brand already has a different owner. Decline the claim, or ask the
                      founder before changing who holds it.
                    </p>
                  )}
                  <BrandClaimDecision
                    claimId={c.id}
                    conflict={conflict}
                    brand={brand?.name ?? 'Brand'}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {done.length > 0 && (
        <section className="space-y-3">
          <h2 className={H2}>Answered</h2>
          <AdminTable
            caption="Answered Claims"
            showCaption={false}
            rows={done}
            rowKey={(c) => c.id}
            columns={[
              {
                key: 'brand',
                head: 'Brand',
                rowHeader: true,
                cell: (c) => (
                  <span className="font-subhead text-ink">
                    {c.directory_brands?.name ?? 'Brand'}
                  </span>
                ),
              },
              {
                key: 'person',
                head: 'Person',
                cell: (c) => (
                  <span className={SOFT}>{c.claimant?.display_name || c.contact_email}</span>
                ),
              },
              {
                key: 'answer',
                head: 'Answer',
                cell: (c) => (
                  <>
                    <StatusPill
                      status={c.status}
                      label={STATUS_LABEL[c.status]}
                    />
                    {c.status === 'declined' && (
                      <span className={`${SOFT} mt-1 block`}>
                        {declineReasonLabel(c.decline_reason)}
                      </span>
                    )}
                  </>
                ),
              },
              {
                key: 'when',
                head: 'When',
                cell: (c) => (
                  <span className={SOFT}>{c.reviewed_at ? when(c.reviewed_at) : ''}</span>
                ),
              },
            ]}
          />
        </section>
      )}
    </div>
  )
}
