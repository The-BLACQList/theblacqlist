'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, Loader2 } from 'lucide-react'
import { blockUserAction, unblockUserAction } from '@/lib/actions/messaging/blockUser'
import { FOCUS_RING, TARGET, actionName } from '@/components/account/refresh/look'

interface Props {
  /** Needed to block; the blocked-customers list only unblocks. */
  conversationId?: string
  customerUserId: string
  blocked: boolean
  /**
   * 'button' in a thread header, 'link' in the blocked-customers list.
   * 'kit-link' is ticket 420's Signed-In Refresh look (44px, 16px, rule 19).
   */
  variant?: 'button' | 'link' | 'kit-link'
  /** Kit only: who is blocked, so a list of Unblock buttons says whose (rule 19). */
  name?: string
}

/**
 * Owner-only. Blocking asks first; unblocking does not. Either way the page is
 * refreshed so the reply box and banner follow.
 */
export function BlockButton({ conversationId, customerUserId, blocked, variant = 'button', name }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function run() {
    if (!blocked) {
      const ok = window.confirm(
        "Block this customer? They won't be able to message any of your businesses. They won't be told."
      )
      if (!ok) return
    }
    setError(null)
    startTransition(async () => {
      const result = blocked
        ? await unblockUserAction(customerUserId)
        : await blockUserAction(conversationId ?? '')
      if ('error' in result) setError(result.error)
      else router.refresh()
    })
  }

  if (variant === 'kit-link') {
    const action = blocked ? 'Unblock' : 'Block'
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={run}
          disabled={pending}
          aria-label={name ? actionName(action, name) : undefined}
          className={`${TARGET} justify-center gap-2 font-subhead text-base font-semibold text-amber underline underline-offset-4 hover:text-ink disabled:opacity-60 ${FOCUS_RING}`}
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {action}
        </button>
        {error && (
          <span role="alert" className="font-subhead text-sm text-[#9E2A2A]">
            {error}
          </span>
        )}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={
          variant === 'link'
            ? 'font-subhead text-xs font-semibold text-brand-black underline underline-offset-2 hover:text-charcoal disabled:opacity-50'
            : 'inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-charcoal/15 bg-white font-subhead text-xs font-semibold text-brand-black hover:bg-pale-lavender transition-colors disabled:opacity-50'
        }
      >
        {pending ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          variant === 'button' && <Ban className="size-3.5" aria-hidden="true" />
        )}
        {blocked ? 'Unblock' : 'Block'}
      </button>
      {error && (
        <span role="alert" className="font-body text-xs text-red-700">
          {error}
        </span>
      )}
    </span>
  )
}
