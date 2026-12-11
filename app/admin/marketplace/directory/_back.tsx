import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft hover:text-amber mb-4 transition-colors"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      {label}
    </Link>
  )
}

export const STATUS_LABEL: Record<string, string> = { draft: 'Draft', listed: 'Listed', hidden: 'Hidden' }

export function formatRange(low: number, high: number): string {
  const f = (c: number) => `$${(c / 100).toFixed(2)}`
  return low === high ? f(low) : `${f(low)}–${f(high)}`
}
