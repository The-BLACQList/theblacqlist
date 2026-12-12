import Link from 'next/link'
import { Store } from 'lucide-react'

import { isFeatureEnabled } from '@/lib/env'
import { declineReasonLabel } from '@/lib/marketplace/brandClaims'
import { createServiceClient } from '@/lib/supabase/server'

// Ticket 212: the "Your Brand" card on /dashboard. A directory brand the person
// holds links to its edit page; a claim we're still checking, or one we
// declined in the last 30 days, says so. Renders nothing otherwise, so it sits
// on both dashboard branches (with or without a business page).

const DECLINED_SHOWN_DAYS = 30

type Line = { key: string; text: string; detail?: string; href?: string; cta?: string }

export async function loadYourBrandLines(userId: string): Promise<Line[]> {
  const db = createServiceClient()
  const since = new Date(Date.now() - DECLINED_SHOWN_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const [{ data: brands }, { data: claims }] = await Promise.all([
    db.from('directory_brands').select('id, name').eq('claimed_by', userId).order('name'),
    db
      .from('directory_brand_claims')
      .select('id, brand_id, status, decline_reason, created_at, reviewed_at, directory_brands(name)')
      .eq('claimant_id', userId)
      .or(`status.eq.pending,and(status.eq.declined,reviewed_at.gte.${since})`)
      .order('created_at', { ascending: false }),
  ])

  const lines: Line[] = []
  const seen = new Set<string>()
  for (const b of brands ?? []) {
    seen.add(b.id)
    lines.push({ key: b.id, text: b.name, href: `/dashboard/brand/${b.id}`, cta: 'Edit Your Brand' })
  }
  for (const c of claims ?? []) {
    if (seen.has(c.brand_id)) continue
    seen.add(c.brand_id)
    const name = (c.directory_brands as { name: string } | null)?.name ?? 'your brand'
    lines.push({
      key: c.id,
      text:
        c.status === 'pending'
          ? `We’re checking your claim for ${name}.`
          : `We couldn’t approve your claim for ${name}.`,
      ...(c.status === 'declined'
        ? { detail: declineReasonLabel(c.decline_reason), href: '/contact', cta: 'Contact Us' }
        : {}),
    })
  }
  return lines
}

export async function YourBrandCard({ userId }: { userId: string }) {
  if (!isFeatureEnabled('marketplaceOpen')) return null
  const lines = await loadYourBrandLines(userId)
  if (lines.length === 0) return null

  return (
    <section
      aria-labelledby="your-brand-heading"
      data-testid="your-brand-card"
      className="flex flex-col gap-3 rounded-xl border border-charcoal/10 bg-white px-5 py-4"
    >
      <div className="flex items-center gap-3">
        <Store className="size-5 shrink-0 text-amber" aria-hidden="true" />
        <h2 id="your-brand-heading" className="font-subhead text-sm font-semibold text-brand-black">
          Your Brand
        </h2>
      </div>
      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.key} className="flex flex-wrap items-center justify-between gap-2 font-body text-sm text-charcoal">
            <span>
              {l.text}
              {l.detail && <span className="block text-xs text-charcoal-soft">{l.detail}</span>}
            </span>
            {l.href && (
              <Link
                href={l.href}
                className="font-subhead text-sm font-semibold text-amber underline-offset-2 hover:underline"
              >
                {l.cta}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
