'use client'

// Track 3d: the bookmark on a Shop card and on the product page. Same glyph
// and the same solid gold "saved" chip as saving a business
// (components/ui/save-icon-button.tsx), so it reads as one action. Signed
// out, the tap is kept and the shopper is sent to sign in; it saves when they
// come back.

import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Bookmark } from 'lucide-react'

import { cn } from '@/lib/utils'
import { SAVE_COPY, saveKey, signInHref, type SaveTarget } from '@/lib/marketplace/productSaves'

import { loadSavedItems, rememberPending, toggleSaved, useSavedItems } from './savedItemsStore'

interface Props extends SaveTarget {
  name: string
  /** `card` floats on the photo; `page` sits beside the product name. */
  variant?: 'card' | 'page'
  /** `kit` is the one on signed-in pages: near-black when saved, no gold on light. */
  surface?: 'public' | 'kit'
  className?: string
}

export function SaveItemButton({ kind, id, name, variant = 'card', surface = 'public', className }: Props) {
  const { keys } = useSavedItems()
  const router = useRouter()
  const pathname = usePathname()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [message, setMessage] = useState('')
  const target = { kind, id }
  const saved = keys.has(saveKey(target))

  async function onClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      const s = await loadSavedItems()
      if (!s.signedIn) {
        rememberPending(target)
        router.push(signInHref(pathname + window.location.search))
        return
      }
      const next = !saved
      setMessage(next ? SAVE_COPY.saved(name) : SAVE_COPY.removed(name))
      const status = await toggleSaved(target, next)
      if (status === 401) {
        rememberPending(target)
        router.push(signInHref(pathname + window.location.search))
      } else if (next ? status !== 201 : status !== 204) {
        setFailed(true)
        setMessage(SAVE_COPY.failed)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={saved}
        aria-label={saved ? SAVE_COPY.remove(name) : SAVE_COPY.save(name)}
        data-testid="save-item"
        className={cn(
          'z-10 flex items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
          variant === 'card' ? 'absolute right-2 top-2 size-10' : 'size-11 shrink-0 ring-1 ring-charcoal/15',
          saved
            ? surface === 'kit'
              ? 'bg-ground text-white'
              : 'bg-amber-gold text-brand-black'
            : variant === 'card'
              ? 'bg-white/90 text-brand-black shadow-sm hover:bg-white'
              : surface === 'kit'
                ? 'bg-white text-brand-black ring-[#85838A] hover:ring-ink'
                : 'bg-white text-brand-black hover:ring-charcoal/40',
          failed && 'ring-2 ring-red-600',
          className
        )}
      >
        <Bookmark className={cn('size-[18px]', saved && 'fill-current')} aria-hidden="true" />
      </button>
      <span className="sr-only" aria-live="polite">
        {message}
      </span>
    </>
  )
}
