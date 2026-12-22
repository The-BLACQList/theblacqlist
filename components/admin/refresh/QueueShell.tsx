import Link from 'next/link'
import type { ReactNode } from 'react'

import { CELL } from '@/components/admin/adminClasses'
import { ROW_ACTION } from '@/components/admin/refresh/buttons'
import { QueueBar, QueueList, type KeyHint } from '@/components/admin/refresh/QueueList'
import { tabCounts } from '@/lib/admin/tabCounts'
import { isFeatureEnabled } from '@/lib/env'

/**
 * Ticket 428: the queue parts for pages both looks share. With the flag off
 * each one steps aside: no eyebrow, no counts asked for, no keys, today's link.
 */
const isNew = () => isFeatureEnabled('signedInRefresh')

export const queueEyebrow = () => (isNew() ? 'Admin · To Review' : undefined)

/** Counts per tab, or none (and no queries) with the flag off. */
export async function queueCounts<K extends string>(
  values: readonly K[],
  count: (value: K) => PromiseLike<{ count: number | null }>
): Promise<Partial<Record<K, number>>> {
  return isNew() ? tabCounts(values, count) : {}
}

export function QueueTabs({ children, hints }: { children: ReactNode; hints: KeyHint[] }) {
  return isNew() ? <QueueBar tabs={children} hints={hints} /> : children
}

export function QueueRows({ children }: { children: ReactNode }) {
  return isNew() ? <QueueList>{children}</QueueList> : children
}

/** The row's one action. Its name carries the item (rule 19). */
export function ReviewLink({ href, item }: { href: string; item: string }) {
  return isNew() ? (
    <Link href={href} aria-label={`Review ${item}`} className={ROW_ACTION}>
      Review
    </Link>
  ) : (
    <Link href={href} className={CELL.link}>
      Review →
    </Link>
  )
}
