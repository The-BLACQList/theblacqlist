import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { shownOwnershipLabel, type OwnershipLabel } from '@/lib/constants/listing'

interface OwnershipBadgeProps {
  label: OwnershipLabel
  /** An ally creator page reads "Ally Creator". */
  entityType?: string | null
  size?: 'small' | 'standard'
  className?: string
}

// Renders for `ally` and `black_institution` only. Every listing is assumed
// Black-owned, so a Black-Owned pill adds noise without adding information; these
// two need saying (founder 2026-10-16 and 2026-12-31). The label data itself is
// unchanged and still drives the Terms disclosure and moderation.
//
// The ownership label (Black-Owned / Ally / Black Institution) is DISTINCT from the trust-tier badge
// (unclaimed/claimed/verified/certified). Trust badges signal verification; this
// signals who the page is about. Colors are deliberately separated from the gold
// trust palette so the two badges never read as the same system. Every pairing
// meets WCAG AA contrast.
const LABEL_CLASSES: Record<OwnershipLabel, string> = {
  black_owned: 'bg-brand-black text-light-gold',
  ally: 'bg-pale-lavender text-brand-black',
  // The border keeps a white pill visible on white cards and on dark heroes.
  black_institution: 'border-brand-black/40 bg-white text-brand-black',
}

export function OwnershipBadge({
  label,
  entityType,
  size = 'small',
  className,
}: OwnershipBadgeProps) {
  const text = shownOwnershipLabel(label, entityType)
  if (!text) return null
  const sizeClasses = size === 'small' ? 'h-[26px] px-2 text-[12px]' : 'h-[32px] px-3 text-[14px]'

  return (
    <Badge
      className={cn(
        'inline-flex items-center rounded-full border-transparent font-semibold leading-none',
        sizeClasses,
        LABEL_CLASSES[label],
        className
      )}
    >
      {text}
    </Badge>
  )
}
