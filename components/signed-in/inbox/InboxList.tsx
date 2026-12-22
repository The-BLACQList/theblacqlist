import Link from 'next/link'
import type { Route } from 'next'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { VisuallyHidden } from '@/components/signed-in/kit/VisuallyHidden'
import { formatListTime } from '@/lib/messaging/format'
import type { ConversationListItem } from '@/lib/messaging/loaders'

/**
 * Ticket 420 (Signed-In Refresh): the Inbox template's conversation list.
 * Board v3: type-led rows, no avatars (DR-002). Line one is the name with the
 * time on the right; line two is "City · preview" in Charcoal. Unread is a
 * 10px ink dot with the word "Unread" for screen readers. The open
 * conversation is the selected row: tint and a 3px ink edge on the left,
 * never a box, and aria-current="page".
 */
export function InboxList({
  items,
  basePath,
  selectedId,
  label = 'Conversations',
}: {
  items: ConversationListItem[]
  basePath: string
  selectedId?: string
  label?: string
}) {
  return (
    <ul
      aria-label={label}
      data-testid="inbox-list"
      className="m-0 list-none overflow-hidden rounded-2xl border border-[#E7E6EB] bg-white p-0"
    >
      {items.map((item) => {
        const selected = item.id === selectedId
        const second = [item.subtitle, item.preview].filter(Boolean).join(' · ')
        return (
          <li key={item.id} className="border-t border-[#E7E6EB] first:border-t-0">
            <Link
              href={`${basePath}/${item.id}` as Route}
              aria-current={selected ? 'page' : undefined}
              data-selected={selected ? 'true' : undefined}
              className={`flex min-h-14 items-start gap-3 px-5 py-3.5 transition-colors hover:bg-[#F4F4F7] ${
                selected ? 'bg-[#F4F4F7] shadow-[inset_3px_0_0_#1D1C1D]' : ''
              } ${FOCUS_RING} focus-visible:-outline-offset-2`}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-subhead text-base font-semibold text-ink">{item.title}</span>
                  <time dateTime={item.lastMessageAt} className="shrink-0 font-subhead text-sm text-charcoal">
                    {formatListTime(item.lastMessageAt)}
                  </time>
                </span>
                {second && <span className="truncate font-subhead text-sm text-charcoal">{second}</span>}
              </span>
              {item.unread && (
                <>
                  <span aria-hidden="true" className="mt-2 size-2.5 shrink-0 rounded-full bg-ink" />
                  <VisuallyHidden>Unread</VisuallyHidden>
                </>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
