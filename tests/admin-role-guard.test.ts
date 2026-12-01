import { beforeEach, describe, expect, it, vi } from 'vitest'

// Ticket 304: an admin with two admin-type rows was sent home from /admin,
// because the role lookup used .maybeSingle() and that errors on two rows.

const h = vi.hoisted(() => ({
  roleRows: [] as { role: string }[],
  /** Rows for users other than the signed-in one (keyed by user_id). */
  otherRows: {} as Record<string, { role: string }[]>,
  inserted: [] as unknown[],
  user: { id: 'u1', email: 'admin@example.test' } as { id: string; email: string } | null,
}))

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`)
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

function rolesQuery() {
  let rows = h.roleRows
  const q = {
    select: () => q,
    eq: (col: string, val: string) => {
      if (col === 'user_id' && val !== h.user?.id) rows = h.otherRows[val] ?? []
      return q
    },
    in: () => q,
    // Like Supabase: maybeSingle errors when more than one row matches.
    maybeSingle: async () =>
      rows.length > 1
        ? { data: null, error: { code: 'PGRST116', message: 'multiple rows' } }
        : { data: rows[0] ?? null, error: null },
    then: (resolve: (v: { data: { role: string }[]; error: null }) => unknown) =>
      resolve({ data: rows, error: null }),
    insert: async (row: unknown) => {
      h.inserted.push(row)
      return { error: null }
    },
  }
  return q
}

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      if (table === 'user_roles') return rolesQuery()
      return { insert: async () => ({ error: null }) }
    },
  }),
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: h.user } }) },
  }),
}))

import { getAdminRole, getAdminSession, highestAdminRole, requireAdmin } from '@/lib/admin/guard'
import { grantAdminRoleAction } from '@/lib/actions/admin/manageAdminRole'

beforeEach(() => {
  h.roleRows = []
  h.otherRows = {}
  h.inserted = []
  h.user = { id: 'u1', email: 'admin@example.test' }
})

describe('getAdminRole (304)', () => {
  it('returns admin for a user with two admin rows', async () => {
    h.roleRows = [{ role: 'admin' }, { role: 'admin' }]
    expect(await getAdminRole('u1')).toBe('admin')
  })

  it('returns super_admin when the user holds admin and super_admin', async () => {
    h.roleRows = [{ role: 'admin' }, { role: 'super_admin' }]
    expect(await getAdminRole('u1')).toBe('super_admin')
  })

  it('returns null with no admin rows', async () => {
    expect(await getAdminRole('u1')).toBeNull()
  })

  it('requireAdmin lets a two-row admin in instead of sending them home', async () => {
    h.roleRows = [{ role: 'super_admin' }, { role: 'admin' }]
    await expect(requireAdmin()).resolves.toMatchObject({ role: 'super_admin' })
  })

  it('requireAdmin still sends a non-admin home', async () => {
    await expect(requireAdmin()).rejects.toThrow('REDIRECT:/')
  })

  it('getAdminSession works for a two-row admin', async () => {
    h.roleRows = [{ role: 'admin' }, { role: 'admin' }]
    expect(await getAdminSession()).toMatchObject({ role: 'admin' })
  })
})

describe('highestAdminRole', () => {
  it('prefers super_admin and ignores other roles', () => {
    expect(highestAdminRole(['owner', 'admin', 'super_admin'])).toBe('super_admin')
    expect(highestAdminRole(['owner', 'admin'])).toBe('admin')
    expect(highestAdminRole(['owner', 'supporter'])).toBeNull()
  })
})

describe('grantAdminRoleAction (304)', () => {
  function form(userId: string) {
    const f = new FormData()
    f.set('user_id', userId)
    return f
  }

  it('does not add a second admin row', async () => {
    h.roleRows = [{ role: 'super_admin' }]
    h.otherRows.u2 = [{ role: 'admin' }]
    const res = await grantAdminRoleAction(null, form('u2'))
    expect(res).toEqual({ error: 'User already has the admin role.' })
    expect(h.inserted).toHaveLength(0)
  })

  it('does not add admin on top of super_admin', async () => {
    h.roleRows = [{ role: 'super_admin' }]
    h.otherRows.u2 = [{ role: 'super_admin' }]
    expect(await grantAdminRoleAction(null, form('u2'))).toEqual({
      error: 'User already has the admin role.',
    })
    expect(h.inserted).toHaveLength(0)
  })

  it('grants admin to a user with no admin role', async () => {
    h.roleRows = [{ role: 'super_admin' }]
    expect(await grantAdminRoleAction(null, form('u2'))).toEqual({ success: true })
    expect(h.inserted).toEqual([{ user_id: 'u2', role: 'admin', granted_by: 'u1' }])
  })
})
