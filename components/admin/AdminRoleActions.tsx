'use client'

import { useActionState } from 'react'
import { grantAdminRoleAction, revokeAdminRoleAction } from '@/lib/actions/admin/manageAdminRole'
import { NEW_ERROR } from '@/components/admin/refresh/buttons'
import { Words } from '@/components/admin/refresh/form'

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
    return (
      <span className="font-body text-xs text-charcoal-faint italic look-new:font-subhead look-new:text-sm look-new:not-italic look-new:text-charcoal">
        <Words today="you">You</Words>
      </span>
    )
  }

  return (
    <div className={`flex items-center justify-end gap-2 look-new:max-md:justify-start`}>
      {error && (
        <p
          role="alert"
          className={`font-body text-xs text-red-600 max-w-[140px] text-right ${NEW_ERROR} look-new:max-w-[220px] look-new:text-sm`}
        >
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
            className={`font-subhead text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50 look-new:inline-flex look-new:min-h-11 look-new:min-w-11 look-new:items-center look-new:whitespace-nowrap look-new:text-sm look-new:underline-offset-4 look-new:hover:underline look-new:text-[#9E2A2A] look-new:hover:text-[#9E2A2A]`}
          >
            Revoke Admin<span className="sr-only hidden look-new:inline"> for {name}</span>
          </button>
        </form>
      ) : (
        <form action={grantDispatch}>
          <input type="hidden" name="user_id" value={userId} />
          <button
            type="submit"
            disabled={isPending}
            className={`font-subhead text-xs font-semibold text-amber hover:text-light-gold disabled:opacity-50 look-new:inline-flex look-new:min-h-11 look-new:min-w-11 look-new:items-center look-new:whitespace-nowrap look-new:text-sm look-new:underline-offset-4 look-new:hover:underline look-new:hover:text-amber`}
          >
            Make Admin<span className="sr-only hidden look-new:inline">, {name}</span>
          </button>
        </form>
      )}
    </div>
  )
}
