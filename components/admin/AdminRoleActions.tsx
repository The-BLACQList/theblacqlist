'use client'

import { useActionState } from 'react'
import { grantAdminRoleAction, revokeAdminRoleAction } from '@/lib/actions/admin/manageAdminRole'
import { KIT_ERROR } from '@/components/admin/refresh/buttons'

interface Props {
  userId: string
  /** Who the row is about, for the button's name. */
  name: string
  adminRoles: { id: string; role: string }[]
  isSelf: boolean
}

export function AdminRoleActions({ userId, name, adminRoles, isSelf }: Props) {
  const [grantState, grantDispatch, grantPending] = useActionState(grantAdminRoleAction, null)
  const [revokeState, revokeDispatch, revokePending] = useActionState(revokeAdminRoleAction, null)

  const isPending = grantPending || revokePending
  const error =
    (grantState as { error?: string } | null)?.error ??
    (revokeState as { error?: string } | null)?.error

  const adminRole = adminRoles.find((r) => r.role === 'admin')
  const hasAdminRole = Boolean(adminRole)

  if (isSelf) {
    return <span className="font-subhead text-sm not-italic text-charcoal">You</span>
  }

  return (
    <div className="flex items-center justify-end gap-2 max-md:justify-start">
      {error && (
        <p role="alert" className={`text-right ${KIT_ERROR} max-w-[220px] text-sm`}>
          {error}
        </p>
      )}
      {hasAdminRole && adminRole ? (
        <form action={revokeDispatch}>
          <input type="hidden" name="user_id" value={userId} />
          <input type="hidden" name="role_id" value={adminRole.id} />
          <button
            type="submit"
            disabled={isPending}
            className="font-subhead font-semibold disabled:opacity-50 inline-flex min-h-11 min-w-11 items-center whitespace-nowrap text-sm underline-offset-4 hover:underline text-[#9E2A2A] hover:text-[#9E2A2A]"
          >
            Revoke Admin<span className="sr-only inline"> for {name}</span>
          </button>
        </form>
      ) : (
        <form action={grantDispatch}>
          <input type="hidden" name="user_id" value={userId} />
          <button
            type="submit"
            disabled={isPending}
            className="font-subhead font-semibold text-amber disabled:opacity-50 inline-flex min-h-11 min-w-11 items-center whitespace-nowrap text-sm underline-offset-4 hover:underline hover:text-amber"
          >
            Make Admin<span className="sr-only inline">, {name}</span>
          </button>
        </form>
      )}
    </div>
  )
}
