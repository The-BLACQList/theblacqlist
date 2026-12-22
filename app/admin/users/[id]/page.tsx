import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { getAccountStanding } from '@/lib/account/standing'
import {
  canStillAppeal,
  formatAppealDate,
  isStandingReasonCode,
  STANDING_REASON_LABELS,
  standingInForce,
} from '@/lib/account/standingRules'
import { isUuid } from '@/lib/messaging/rules'
import { createServiceClient } from '@/lib/supabase/server'
import { AccountStandingActions } from '@/components/admin/AccountStandingActions'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { StandingBadge } from '@/components/admin/StandingBadge'
import { AdminCount, AdminRow } from '@/components/admin/AdminKit'
import { CHIP_NOTE, DETAIL_TITLE, LINE, NOTE, PANEL, TAG_NEW } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { isFeatureEnabled } from '@/lib/env'

export const metadata: Metadata = { title: 'User' }

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ queue?: string }>
}

const ROW_PLAIN = { dt: 'w-40' }

function when(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York' }) : null
}

/**
 * Ticket 303. One account: who it is, its standing, and the Restrict, Ban,
 * Lift and Appeal Received controls. Reached from /admin/users and from the
 * message and review report pages (?queue=<report id> resolves that report).
 */
export default async function AdminUserDetailPage({ params, searchParams }: PageProps) {
  const session = await requireAdmin()
  const { id } = await params
  const { queue } = await searchParams
  if (!isUuid(id)) notFound()
  const queueId = isUuid(queue) ? queue : null

  const service = createServiceClient()
  const { data: authData } = await service.auth.admin.getUserById(id)
  const user = authData?.user
  if (!user) notFound()

  const [labels, standing, rolesRes, listingsRes] = await Promise.all([
    resolveUserLabels(service, [id]),
    getAccountStanding(service, id),
    service
      .from('user_roles')
      .select('role')
      .eq('user_id', id)
      .in('role', ['admin', 'super_admin']),
    service
      .from('listings')
      .select('id, name, status, discover_hold, entity_type')
      .eq('owner_user_id', id)
      .is('deleted_at', null)
      .order('name')
      .limit(50),
  ])

  const status = standingInForce(standing)
  const isAdmin = (rolesRes.data ?? []).length > 0
  const disabledReason =
    id === session.user.id
      ? 'This is your account. Another admin has to change its standing.'
      : isAdmin
        ? 'This account is an admin. Remove its admin role first.'
        : null
  const reasonLabel =
    standing && isStandingReasonCode(standing.reason_code)
      ? STANDING_REASON_LABELS[standing.reason_code]
      : null
  const listings = listingsRes.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title={labels[id] ?? UNKNOWN_USER_LABEL}
        back={{ href: '/admin/users', label: 'Back to Users' }}
        meta={
          <>
            <StandingBadge status={status} />
            {isAdmin && (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold font-subhead bg-amber-gold/10 text-amber-800 border-amber-200 ${TAG_NEW}`}
              >
                Admin
              </span>
            )}
            {queueId && (
              <span className={NOTE}>
                From a report. Restrict or Ban marks that report resolved.
              </span>
            )}
          </>
        }
        plain={{ back: 'row', wrap: 'block', meta: 'flex flex-wrap items-center gap-2 mt-1.5' }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Account</h2>
            <dl>
              <AdminRow empty="None" plain={ROW_PLAIN} label="Email" value={user.email ?? null} />
              <AdminRow
                empty="None"
                plain={ROW_PLAIN}
                label="User ID"
                value={<span className="font-mono text-xs break-all look-new:text-sm">{id}</span>}
              />
              <AdminRow
                empty="None"
                plain={ROW_PLAIN}
                label="Joined"
                value={when(user.created_at)}
              />
              <AdminRow
                empty="None"
                plain={ROW_PLAIN}
                label="Last Sign In"
                value={when(user.last_sign_in_at) ?? 'Never'}
              />
            </dl>
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Standing</h2>
            {standing ? (
              <dl>
                <AdminRow
                  empty="None"
                  plain={ROW_PLAIN}
                  label="Status"
                  value={
                    status
                      ? status === 'banned'
                        ? 'Banned'
                        : 'Restricted'
                      : isFeatureEnabled('signedInRefresh')
                        ? `Lifted · Was ${standing.status === 'banned' ? 'Banned' : 'Restricted'}`
                        : `Lifted (was ${standing.status})`
                  }
                />
                <AdminRow
                  empty="None"
                  plain={ROW_PLAIN}
                  label="Reason"
                  value={reasonLabel ?? standing.reason_code}
                />
                <AdminRow
                  empty="None"
                  plain={ROW_PLAIN}
                  label="Note"
                  value={<p className="whitespace-pre-wrap">{standing.note}</p>}
                />
                <AdminRow
                  empty="None"
                  plain={ROW_PLAIN}
                  label="Set"
                  value={when(standing.set_at)}
                />
                <AdminRow
                  empty="None"
                  plain={ROW_PLAIN}
                  label="Appeal By"
                  value={formatAppealDate(standing.appeal_until)}
                />
                <AdminRow
                  empty="None"
                  plain={ROW_PLAIN}
                  label="Appeal Received"
                  value={when(standing.appeal_received_at)}
                />
                {standing.lifted_at && (
                  <AdminRow
                    empty="None"
                    plain={ROW_PLAIN}
                    label="Lifted"
                    value={when(standing.lifted_at)}
                  />
                )}
              </dl>
            ) : (
              <p className={LINE}>In good standing. Nothing on record.</p>
            )}
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>
              Pages They Own
              <AdminCount n={listings.length} />
            </h2>
            {listings.length === 0 ? (
              <p className={LINE}>None.</p>
            ) : (
              <ul className="divide-y divide-charcoal/8 look-new:divide-[#E7E6EB]">
                {listings.map((l) => (
                  <li
                    key={l.id}
                    className="flex items-center justify-between gap-3 py-2 look-new:flex-wrap"
                  >
                    <Link
                      href={`/admin/entities/${l.id}`}
                      className="font-subhead text-sm font-semibold text-brand-black hover:text-amber look-new:inline-flex look-new:min-h-11 look-new:items-center"
                    >
                      {l.name}
                    </Link>
                    <span className="flex items-center gap-2 look-new:flex-wrap">
                      {l.discover_hold && (
                        <span className={`${CHIP_NOTE} ${TAG_NEW}`}>Out of Discover</span>
                      )}
                      <AdminStatusBadge status={l.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-4`}>Admin Actions</h2>
            <AccountStandingActions
              userId={id}
              status={status}
              appealOpen={canStillAppeal(standing)}
              queueId={queueId}
              disabledReason={disabledReason}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
