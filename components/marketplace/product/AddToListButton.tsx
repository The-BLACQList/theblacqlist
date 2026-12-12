'use client'

import { useState } from 'react'
import { Check, Plus } from 'lucide-react'

import { addToWorkingList, type AddResult } from '@/lib/marketplace/workingList'

import { HERO_COPY } from './copy'

// Ticket 217: Add to My List for a directory item. One line on the shopper's
// list (215's working list, kept on this device): the product with its brand,
// so Shop My List (218) can find it again.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

/** "Black Castor Oil by Tropic Isle", or the name alone when it already names the brand. */
export function listLine(name: string, brand: string): string {
  return name.toLowerCase().includes(brand.toLowerCase()) ? name : `${name} by ${brand}`
}

const SAID: Record<Exclude<AddResult, 'empty'>, string> = {
  added: HERO_COPY.added,
  already: HERO_COPY.already,
  full: HERO_COPY.full,
}

export function AddToListButton({ name, brand, variant = 'hero' }: { name: string; brand: string; variant?: 'hero' | 'bar' }) {
  const [said, setSaid] = useState<AddResult | null>(null)
  const done = said === 'added' || said === 'already'

  return (
    <div className={variant === 'bar' ? 'flex min-w-0 flex-1 items-center gap-3' : 'space-y-2'}>
      <button
        type="button"
        onClick={() => setSaid(addToWorkingList(listLine(name, brand)))}
        data-testid={variant === 'bar' ? 'add-to-list-bar' : 'add-to-list'}
        className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-gold hover:bg-brand-black/90 ${focusRing}`}
      >
        {done ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
        {HERO_COPY.addToList}
      </button>
      <p role="status" className="min-w-0 font-body text-sm text-brand-black">
        {said && said !== 'empty' ? SAID[said] : null}
      </p>
    </div>
  )
}
