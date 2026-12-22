import Link from 'next/link'
import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminRoleActions } from '@/components/admin/AdminRoleActions'
import { StandingBadge } from '@/components/admin/StandingBadge'
import { standingInForce, type StandingStatus } from '@/lib/account/standingRules'
import { AdminCount, AdminEmpty, AdminPager, AdminTable } from '@/components/admin/AdminKit'
import { CELL, TAG_NEW } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { Words } from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'Users' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** An email that wraps before its @ in the new look, so no word is cut in two. */
function Email({ value }: { value: string }) {
  const at = value.lastIndexOf('@')
  if (at < 1) return value
  return (
    <>
      {value.slice(0, at)}
      <wbr className="hidden look-new:inline" />
      {value.slice(at)}
    </>
  )
}

interface PageProps {
  searchParams: Promise<{ page?: string }>
}

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const session = await requireAdmin()
  const { page = '1' } = await searchParams

  const pageNum = Math.max(1, parseInt(page))
  const perPage = 50

  const serviceClient = createServiceClient()

  // Auth users — paginated
  const { data: authData } = await serviceClient.auth.admin.listUsers({
    page: pageNum,
    perPage,
  })

  const users = authData?.users ?? []
  const totalCount = (authData as { total?: number } | null)?.total ?? 0
  const totalPages = Math.ceil(totalCount / perPage)

  const userIds = users.map((u) => u.id)

  // Fetch profiles
  const profileMap: Record<string, string | null> = {}
  if (userIds.length > 0) {
    const { data: profiles } = await serviceClient
      .from('profiles')
      .select('id, display_name')
      .in('id', userIds)
    for (const p of profiles ?? []) {
      profileMap[p.id] = p.display_name
    }
  }

  // Fetch platform admin roles (admin / super_admin only — not owner roles)
  const adminRoleMap: Record<string, { id: string; role: string }[]> = {}
  if (userIds.length > 0) {
    const { data: roleRows } = await serviceClient
      .from('user_roles')
      .select('id, user_id, role')
      .in('user_id', userIds)
      .in('role', ['admin', 'super_admin'])
    for (const r of roleRows ?? []) {
      if (!adminRoleMap[r.user_id]) adminRoleMap[r.user_id] = []
      adminRoleMap[r.user_id]!.push({ id: r.id, role: r.role })
    }
  }

  // Ticket 303: standing per user (rows exist only for restricted or banned accounts).
  const standingMap: Record<string, StandingStatus> = {}
  if (userIds.length > 0) {
    const { data: standingRows } = await serviceClient
      .from('account_standing')
      .select(
        'user_id, status, reason_code, note, set_at, appeal_until, appeal_received_at, lifted_at'
      )
      .in('user_id', userIds)
      .is('lifted_at', null)
    for (const row of standingRows ?? []) {
      const s = standingInForce(row)
      if (s) standingMap[row.user_id] = s
    }
  }

  const isSuperAdmin = session.role === 'super_admin'

  const userRows = users.map((user) => {
    const displayName = profileMap[user.id]
    const adminRoles = adminRoleMap[user.id] ?? []
    const isAdmin = adminRoles.length > 0
    return { user, displayName, adminRoles, isAdmin }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        sub={
          <>
            All registered users and their platform roles.
            {totalCount > 0 && (
              <span className="ml-1 text-charcoal-faint look-new:text-charcoal">
                <AdminCount n={totalCount} word=" total" lead="" />
              </span>
            )}
          </>
        }
      />

      {users.length === 0 ? (
        <AdminEmpty
          title="No Users"
          plain="No users found."
          body="People show up here when they sign up."
        />
      ) : (
        <AdminTable
          caption={'All Users'}
          rows={userRows}
          rowKey={({ user }) => user.id}
          columns={[
            {
              key: 'user',
              head: 'User',
              rowHeader: true,
              // A long email wraps rather than push the action column out of view.
              cellClass: 'look-new:[overflow-wrap:anywhere]',
              cell: ({ user, displayName }) => (
                <>
                  <p className={CELL.name}>
                    {displayName ??
                      (user.email ? (
                        <Email value={user.email} />
                      ) : (
                        <Words today="—">No Email</Words>
                      ))}
                  </p>
                  {displayName && user.email && (
                    <p className={CELL.sub}>
                      <Email value={user.email} />
                    </p>
                  )}
                  <p className={CELL.id}>{user.id.slice(0, 8)}…</p>
                </>
              ),
            },
            {
              key: 'admin',
              head: 'Admin Roles',
              hideBelow: 'md',
              cell: ({ adminRoles, isAdmin }) => (
                <>
                  {isAdmin ? (
                    <div className="flex flex-wrap gap-1">
                      {adminRoles.map((r) => (
                        <span
                          key={r.id}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold font-subhead bg-amber-gold/10 text-amber-800 border-amber-200 ${TAG_NEW}`}
                        >
                          {r.role === 'super_admin' ? 'Super Admin' : 'Admin'}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className={CELL.none}>
                      <Words today="—">None</Words>
                    </span>
                  )}
                </>
              ),
            },
            {
              key: 'standing',
              head: 'Standing',
              cell: ({ user }) => <StandingBadge status={standingMap[user.id] ?? null} />,
            },
            {
              key: 'joined',
              head: 'Joined',
              hideBelow: 'lg',
              cell: ({ user }) => (
                <span className={CELL.text}>
                  {user.created_at ? formatDate(user.created_at) : <Words today="—">Unknown</Words>}
                </span>
              ),
            },
            {
              key: 'last',
              head: 'Last Sign In',
              hideBelow: 'lg',
              cell: ({ user }) => (
                <span className={CELL.text}>
                  {user.last_sign_in_at ? formatDate(user.last_sign_in_at) : 'Never'}
                </span>
              ),
            },
          ]}
          action={{
            head: 'Manage',
            cell: ({ user, displayName, adminRoles }) => (
              <div className="flex items-center justify-end gap-3 look-new:gap-5 look-new:max-xl:flex-col look-new:max-xl:items-end look-new:max-xl:gap-0 look-new:max-md:flex-row look-new:max-md:items-center look-new:max-md:justify-start look-new:max-md:gap-5">
                <Link href={`/admin/users/${user.id}`} className={CELL.link}>
                  Manage
                  <span className="sr-only hidden look-new:inline">
                    {' '}
                    {displayName ?? user.email}
                  </span>
                </Link>
                {isSuperAdmin && (
                  <AdminRoleActions
                    userId={user.id}
                    name={displayName ?? user.email ?? user.id.slice(0, 8)}
                    adminRoles={adminRoles}
                    isSelf={user.id === session.user.id}
                  />
                )}
              </div>
            ),
          }}
          footer={
            <AdminPager
              page={pageNum}
              pages={totalPages}
              total={totalCount}
              href={(n) => `/admin/users?page=${n}`}
            />
          }
        />
      )}
    </div>
  )
}
