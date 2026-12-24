import { beforeEach, describe, expect, it, vi } from 'vitest'

// Ticket 243: the plan is cancelled before anything is deleted, and a failed
// cancel keeps the account.

const h = vi.hoisted(() => {
  const calls: string[] = []
  const cancelPlans = vi.fn(async () => {
    calls.push('cancelPlans')
    return { canceled: [], pagesChanged: 0 }
  })
  const deleteUser = vi.fn(async () => {
    calls.push('deleteUser')
    return { error: null }
  })
  // Ticket 492: its own rules are tested in private-documents-492.test.ts.
  const clearPrivateRecords = vi.fn(async () => {
    calls.push('clearPrivateRecords')
  })
  const user = { id: 'user-1', email: 'owner@example.com' }
  // Ticket 293: receipt rows cascade with the account; their photos don't.
  const receiptRows: { file_path: string | null }[] = []
  // Ticket 475: the owner's pages, whose kept import finds go too.
  const pageRows: { id: string }[] = []
  const heldError: { current: { code: string } | null } = { current: null }

  const service = {
    from(table: string) {
      const builder = {
        select: () => builder,
        delete: () => {
          calls.push(`delete:${table}`)
          return builder
        },
        eq: () => builder,
        in: (column: string, ids: string[]) => {
          calls.push(`in:${table}:${column}:${ids.join(',')}`)
          return builder
        },
        maybeSingle: async () => ({ data: null, error: null }),
        then: (resolve: (v: unknown) => unknown) =>
          resolve({
            data: table === 'receipt_uploads' ? receiptRows : table === 'listings' ? pageRows : [],
            error: table === 'import_held' ? heldError.current : null,
          }),
      }
      return builder
    },
    auth: { admin: { deleteUser } },
    storage: {
      from: (bucket: string) => ({
        remove: vi.fn(async (paths: string[]) => {
          calls.push(`remove:${bucket}:${paths.join(',')}`)
          return {}
        }),
      }),
    },
  }

  return {
    calls,
    receiptRows,
    pageRows,
    heldError,
    cancelPlans,
    clearPrivateRecords,
    deleteUser,
    user,
    service,
    createClient: vi.fn(async () => ({
      auth: {
        getUser: async () => ({ data: { user } }),
        signOut: vi.fn(async () => ({})),
      },
    })),
    redirect: vi.fn((to: string) => {
      throw Object.assign(new Error('NEXT_REDIRECT'), { to })
    }),
  }
})

vi.mock('next/navigation', () => ({ redirect: h.redirect }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: h.createClient,
  createServiceClient: () => h.service,
}))
vi.mock('@/lib/services/billing/accountDeletion', () => ({
  cancelPlansForDeletedAccount: h.cancelPlans,
}))
vi.mock('@/lib/services/account/privateRecords', () => ({
  clearPrivateRecords: h.clearPrivateRecords,
}))

import { deleteAccountAction } from '@/lib/actions/account/deleteAccount'

function form(confirm: string) {
  const fd = new FormData()
  fd.set('confirm', confirm)
  return fd
}

beforeEach(() => {
  vi.clearAllMocks()
  h.calls.length = 0
  h.receiptRows.length = 0
  h.pageRows.length = 0
  h.heldError.current = null
})

describe('deleteAccountAction and the paid plan', () => {
  it('cancels the plan first, then deletes', async () => {
    await expect(deleteAccountAction(null, form('DELETE'))).rejects.toThrow('NEXT_REDIRECT')

    expect(h.cancelPlans).toHaveBeenCalledWith(h.service, { id: 'user-1', email: 'owner@example.com' })
    expect(h.calls[0]).toBe('cancelPlans')
    expect(h.calls.indexOf('cancelPlans')).toBeLessThan(h.calls.indexOf('delete:reviews'))
    expect(h.calls.at(-1)).toBe('deleteUser')
    expect(h.redirect).toHaveBeenCalledWith('/sign-in?deleted=1')
  })

  it('keeps the account when the plan cannot be cancelled', async () => {
    h.cancelPlans.mockRejectedValueOnce(new Error('stripe down'))

    const res = await deleteAccountAction(null, form('DELETE'))

    expect(res).toEqual({ error: expect.stringContaining("couldn't cancel your paid plan") })
    expect(h.deleteUser).not.toHaveBeenCalled()
    expect(h.calls).toEqual([])
  })

  it('does not touch the plan without the DELETE confirmation', async () => {
    const res = await deleteAccountAction(null, form('delete me'))
    expect(res).toEqual({ error: 'Type DELETE to confirm.' })
    expect(h.cancelPlans).not.toHaveBeenCalled()
  })
})

describe('deleteAccountAction and private records (ticket 492)', () => {
  it('clears them after the plan and before anything else', async () => {
    await expect(deleteAccountAction(null, form('DELETE'))).rejects.toThrow('NEXT_REDIRECT')
    expect(h.clearPrivateRecords).toHaveBeenCalledWith(h.service, 'user-1')
    expect(h.calls.slice(0, 2)).toEqual(['cancelPlans', 'clearPrivateRecords'])
  })

  it('keeps the account when they cannot be cleared', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    h.clearPrivateRecords.mockRejectedValueOnce(new Error('storage down'))
    const res = await deleteAccountAction(null, form('DELETE'))
    expect(res).toEqual({ error: expect.stringContaining("couldn't remove your documents") })
    expect(h.calls).toEqual(['cancelPlans'])
    log.mockRestore()
  })
})

describe('deleteAccountAction and kept import finds (ticket 475)', () => {
  it("removes them for the owner's pages before the account goes", async () => {
    h.pageRows.push({ id: 'page-1' }, { id: 'page-2' })
    await expect(deleteAccountAction(null, form('DELETE'))).rejects.toThrow('NEXT_REDIRECT')
    expect(h.calls).toContain('in:import_held:listing_id:page-1,page-2')
    expect(h.calls.indexOf('delete:import_held')).toBeLessThan(h.calls.indexOf('deleteUser'))
  })

  it('still deletes the account where the table does not exist, without logging', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    h.pageRows.push({ id: 'page-1' })
    h.heldError.current = { code: 'PGRST205' }
    await expect(deleteAccountAction(null, form('DELETE'))).rejects.toThrow('NEXT_REDIRECT')
    expect(h.deleteUser).toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('touches nothing when the person has no pages', async () => {
    await expect(deleteAccountAction(null, form('DELETE'))).rejects.toThrow('NEXT_REDIRECT')
    expect(h.calls).not.toContain('delete:import_held')
  })
})

describe('deleteAccountAction and receipts (ticket 293)', () => {
  it('removes the receipt photos after the account is gone', async () => {
    h.receiptRows.push({ file_path: 'user-1/a.jpg' }, { file_path: null }, { file_path: 'user-1/b.pdf' })

    await expect(deleteAccountAction(null, form('DELETE'))).rejects.toThrow('NEXT_REDIRECT')

    const remove = 'remove:receipt-uploads:user-1/a.jpg,user-1/b.pdf'
    expect(h.calls).toContain(remove)
    expect(h.calls.indexOf('deleteUser')).toBeLessThan(h.calls.indexOf(remove))
  })

  it('leaves the photos alone when the delete fails', async () => {
    h.receiptRows.push({ file_path: 'user-1/a.jpg' })
    h.deleteUser.mockResolvedValueOnce({ error: { message: 'db' } } as never)

    const res = await deleteAccountAction(null, form('DELETE'))

    expect(res).toHaveProperty('error')
    expect(h.calls.some((c) => c.startsWith('remove:'))).toBe(false)
  })
})
