import type { Metadata } from 'next'
import Link from 'next/link'

import { BrandClaimDecision } from '@/components/admin/directory/BrandClaimDecision'
import { requireAdmin } from '@/lib/admin/guard'
import { BRAND_CLAIM_ROLE_LABEL, declineReasonLabel } from '@/lib/marketplace/brandClaims'
import { createServiceClient } from '@/lib/supabase/server'

import { BackLink } from '../_back'

export const metadata: Metadata = { title: 'Brand Claims' }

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
      <div>
        <BackLink href="/admin/marketplace/directory" label="Brand Directory" />
        <h1 className="font-headline text-2xl text-brand-black">Brand Claims</h1>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
          People asking to manage a directory brand. Check the email against the brand’s website before you approve.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="font-subhead text-sm font-semibold uppercase tracking-wide text-charcoal-soft">
          Waiting ({open.length})
        </h2>
        {open.length === 0 ? (
          <p className="rounded-xl border border-charcoal/10 bg-white px-5 py-8 text-center font-body text-sm text-charcoal-soft">
            No claims waiting.
          </p>
        ) : (
          <ul className="space-y-3">
            {open.map((c) => {
              const brand = c.directory_brands
              const conflict = !!brand?.claimed_by && brand.claimed_by !== c.claimant_id
              return (
                <li key={c.id} className="rounded-xl border border-charcoal/10 bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link
                      href={`/admin/marketplace/directory/${c.brand_id}`}
                      className="font-subhead text-base font-semibold text-brand-black hover:text-amber"
                    >
                      {brand?.name ?? 'Brand'}
                    </Link>
                    <span className="font-body text-xs text-charcoal-soft">Sent {when(c.created_at)}</span>
                  </div>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 font-body text-sm">
                    <div>
                      <dt className="inline text-charcoal-soft">Person: </dt>
                      <dd className="inline text-charcoal">{c.claimant?.display_name || 'No name on profile'}</dd>
                    </div>
                    <div>
                      <dt className="inline text-charcoal-soft">Role: </dt>
                      <dd className="inline text-charcoal">{BRAND_CLAIM_ROLE_LABEL[c.role_at_brand] ?? c.role_at_brand}</dd>
                    </div>
                    <div>
                      <dt className="inline text-charcoal-soft">Email: </dt>
                      <dd className="inline text-charcoal break-all">{c.contact_email}</dd>
                    </div>
                    <div>
                      <dt className="inline text-charcoal-soft">Brand Website: </dt>
                      <dd className="inline text-charcoal break-all">
                        {brand?.website_url ? (
                          <a href={brand.website_url} target="_blank" rel="noreferrer" className="hover:text-amber">
                            {brand.website_url}
                          </a>
                        ) : (
                          'None on file'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline text-charcoal-soft">Attest: </dt>
                      <dd className="inline text-charcoal">
                        {c.attest_version}, {when(c.attested_at)}
                      </dd>
                    </div>
                  </dl>
                  {conflict && (
                    <p className="rounded-lg bg-amber-gold/10 px-3 py-2 font-body text-xs text-charcoal">
                      This brand already has a different owner. Decline the claim, or ask the founder before changing
                      who holds it.
                    </p>
                  )}
                  <BrandClaimDecision claimId={c.id} conflict={conflict} />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {done.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-subhead text-sm font-semibold uppercase tracking-wide text-charcoal-soft">Answered</h2>
          <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 bg-[#f5f5f7]">
                  {['Brand', 'Person', 'Answer', 'When'].map((h) => (
                    <th
                      key={h}
                      className="px-5 py-3 text-left font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal/5">
                {done.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3 font-body text-charcoal">{c.directory_brands?.name ?? 'Brand'}</td>
                    <td className="px-5 py-3 font-body text-charcoal-soft">
                      {c.claimant?.display_name || c.contact_email}
                    </td>
                    <td className="px-5 py-3 font-body text-charcoal">
                      {STATUS_LABEL[c.status] ?? c.status}
                      {c.status === 'declined' && (
                        <span className="text-charcoal-soft">: {declineReasonLabel(c.decline_reason)}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 font-body text-charcoal-soft">
                      {c.reviewed_at ? when(c.reviewed_at) : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
