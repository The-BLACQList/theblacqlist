import Link from 'next/link'
import type { ReactNode } from 'react'
import { ROW_ACTION } from '@/components/admin/refresh/buttons'
import { QueueBar, QueueList, type KeyHint } from '@/components/admin/refresh/QueueList'
import { tabCounts } from '@/lib/admin/tabCounts'

/**
 * Ticket 428: the parts every admin queue shares: eyebrow, counts, tabs with
 * their keys, rows and the Review link.
 */

export const queueEyebrow = () => 'Admin · To Review'

/** Counts per tab. */
export async function queueCounts<K extends string>(
  values: readonly K[],
  count: (value: K) => PromiseLike<{ count: number | null }>
): Promise<Partial<Record<K, number>>> {
  return tabCounts(values, count)
}

export function QueueTabs({ children, hints }: { children: ReactNode; hints: KeyHint[] }) {
  return <QueueBar tabs={children} hints={hints} />
}

export function QueueRows({ children }: { children: ReactNode }) {
  return <QueueList>{children}</QueueList>
}

/** The row's one action. Its name carries the item (rule 19). */
export function ReviewLink({ href, item }: { href: string; item: string }) {
  return (
    <Link href={href} aria-label={`Review ${item}`} className={ROW_ACTION}>
      Review
    </Link>
  )
}
