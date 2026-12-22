import { notFound } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'

import { AdminRow } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { roleWord } from '@/components/admin/refresh/ClaimsNew'
import { TEXT_LINK } from '@/components/admin/refresh/buttons'
import { ClaimDecide, MoveBack } from '@/components/admin/refresh/Decide'
import { History, type HistoryItem } from '@/components/admin/refresh/History'
import { Card } from '@/components/signed-in/kit/Card'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { Tag } from '@/components/signed-in/kit/Tag'
import { agoWords } from '@/lib/admin/ago'
import { claimProof } from '@/lib/admin/queueFacts'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { createServiceClient } from '@/lib/supabase/server'

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five']

const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'America/New_York',
  })

/** "yesterday", "2 days ago" inside a sentence; a date keeps its capital. */
const agoInline = (iso: string) => {
  const words = agoWords(iso)
  return /^(Just|Yesterday)/.test(words)
    ? words.toLowerCase()
    : /ago$/.test(words)
      ? words
      : `on ${words}`
}

/** Ticket 428: one claim. The proof first, the decision beside it. */
export async function ClaimDetailNew({ id }: { id: string }) {
  const db = createServiceClient()
  const { data: claim } = await db
    .from('claims')
    .select(
      'id, status, role_at_business, verification_email, verification_phone, verification_doc_paths, notes, rejection_reason, submitted_at, created_at, reviewed_at, claimant_user_id, reviewed_by, listing_id, listings!claims_listing_id_fkey(id, name, status, trust_tier, created_at, owner_user_id, cover_image_path, logo_path, categories(name), cities(name), listing_details_business(website_url))'
    )
    .eq('id', id)
    .maybeSingle()
  if (!claim) notFound()

  const page = claim.listings as {
    id: string
    name: string
    status: string
    trust_tier: string
    created_at: string
    owner_user_id: string | null
    cover_image_path: string | null
    logo_path: string | null
    categories: { name: string } | null
    cities: { name: string } | null
    listing_details_business: { website_url: string | null } | null
  } | null
  const waiting = claim.status === 'pending' || claim.status === 'under_review'
  const sent = claim.submitted_at ?? claim.created_at
  const website = page?.listing_details_business?.website_url ?? null

  const items = claimProof({
    email: claim.verification_email,
    phone: claim.verification_phone,
    files: claim.verification_doc_paths,
    website,
  })
  const [labels, next, files] = await Promise.all([
    resolveUserLabels(db, [claim.claimant_user_id, claim.reviewed_by, page?.owner_user_id]),
    waiting
      ? db
          .from('claims')
          .select('id')
          .eq('status', 'pending')
          .neq('id', id)
          .gte('submitted_at', sent)
          .order('submitted_at', { ascending: true })
          .limit(1)
          .maybeSingle()
      : null,
    Promise.all(
      items.map(async ({ path }) => {
        if (!path) return null
        const { data } = await db.storage.from('verification-docs').createSignedUrl(path, 3600)
        return data?.signedUrl ?? null
      })
    ),
  ])
  const who =
    (claim.claimant_user_id && labels[claim.claimant_user_id]) ||
    claim.verification_email ||
    UNKNOWN_USER_LABEL
  const place = page?.name ?? 'Unknown Place'
  const role = roleWord(claim.role_at_business)
  const admin = (claim.reviewed_by && labels[claim.reviewed_by]) || 'An admin'
  const photo = resolveMediaPath(page?.logo_path ?? page?.cover_image_path)

  const history: HistoryItem[] = [{ text: `${who} sent the claim.`, at: sent }]
  if (!waiting && claim.reviewed_at) {
    history.push({
      text: `${admin} ${claim.status === 'approved' ? 'approved' : 'rejected'} it.`,
      at: claim.reviewed_at,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={place}
        back={{ href: '/admin/claims', label: 'Claims' }}
        sub={`${who} says they are the ${role?.toLowerCase() ?? 'owner'}. Sent ${agoInline(sent)}.`}
        actions={<AdminStatusBadge status={claim.status} />}
        plain={{ back: 'row' }}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-6">
          <Card
            title="Proof"
            titleId="proof-title"
            sub={
              items.length === 0
                ? 'Nothing was sent with this claim.'
                : `${NUMBERS[items.length] ?? items.length} ${items.length === 1 ? 'kind' : 'kinds'} of proof.`
            }
          >
            <ul className="m-0 grid list-none gap-3 p-0">
              {items.map((item, i) => (
                <li key={item.key} className="rounded-xl border border-[#E7E6EB] p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className="m-0 font-subhead text-base font-semibold text-ink">
                      {item.title}
                    </h3>
                    {item.tag && <Tag>{item.tag}</Tag>}
                  </div>
                  <p className="m-0 mt-1 break-words font-body text-base text-charcoal">
                    {item.line}
                  </p>
                  {item.path &&
                    (files[i] ? (
                      <a
                        href={files[i]}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={TEXT_LINK}
                      >
                        Open {item.title}
                      </a>
                    ) : (
                      <p className="m-0 mt-1 font-body text-base text-ink">
                        This file can&apos;t be opened. It may have been removed.
                      </p>
                    ))}
                </li>
              ))}
            </ul>
            {website && (
              <p className="m-0 mt-4 break-words font-body text-base text-charcoal">
                Website on the page: {website}
              </p>
            )}
            {claim.notes && (
              <div className="mt-4 border-t border-[#E7E6EB] pt-4">
                <h3 className="m-0 font-subhead text-base font-semibold text-ink">Their Note</h3>
                <p className="m-0 mt-1 whitespace-pre-wrap break-words font-body text-base text-ink">
                  {claim.notes}
                </p>
              </div>
            )}
          </Card>

          {page && (
            <Card
              title="The Page"
              titleId="page-title"
              action={
                <Link
                  href={`/admin/entities/${page.id}`}
                  aria-label={`Open Page: ${place}`}
                  className={TEXT_LINK}
                >
                  Open Page
                </Link>
              }
            >
              <div className="flex items-start gap-4">
                {photo && (
                  <Image
                    src={photo}
                    alt=""
                    width={72}
                    height={72}
                    unoptimized
                    className="size-[72px] shrink-0 rounded-xl border border-[#E7E6EB] object-cover"
                  />
                )}
                <div className="min-w-0 font-subhead">
                  <p className="m-0 break-words text-base font-semibold text-ink">{place}</p>
                  <p className="m-0 text-base text-charcoal">
                    {[page.categories?.name, page.cities?.name].filter(Boolean).join(' · ')}
                  </p>
                  <p className="m-0 text-sm text-charcoal">
                    {page.owner_user_id
                      ? `Owner: ${labels[page.owner_user_id] ?? UNKNOWN_USER_LABEL}`
                      : 'No owner yet'}{' '}
                    · Listed {monthYear(page.created_at)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <AdminStatusBadge status={page.status} />
                    <AdminStatusBadge status={page.trust_tier} />
                  </div>
                </div>
              </div>
            </Card>
          )}

          <History items={history} />

          <Card>
            <Disclosure label="Claim and User IDs">
              <dl className="m-0">
                <AdminRow label="Claim ID" value={claim.id} />
                <AdminRow label="User ID" value={claim.claimant_user_id} />
              </dl>
            </Disclosure>
          </Card>
        </div>

        {waiting ? (
          <ClaimDecide
            claimId={claim.id}
            place={place}
            claimant={who}
            nextId={next?.data?.id ?? null}
          />
        ) : (
          <Card title="Decision" titleId="decision-title">
            <div className="grid gap-4">
              {claim.rejection_reason && (
                <p className="m-0 whitespace-pre-wrap break-words font-body text-base text-ink">
                  Reason: {claim.rejection_reason}
                </p>
              )}
              {claim.status === 'approved' || claim.status === 'rejected' ? (
                <>
                  <p className="m-0 font-body text-base text-charcoal">
                    {claim.status === 'approved'
                      ? `Moving this back takes the page away from ${who} until you decide again. They have already had the approval email.`
                      : `Moving this back lets you decide again. ${who} has already had the rejection email.`}
                  </p>
                  <MoveBack kind="claim" id={claim.id} from={claim.status} place={place} />
                </>
              ) : (
                <p className="m-0 font-body text-base text-charcoal">
                  {who} took this claim back, so there is nothing to decide.
                </p>
              )}
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
