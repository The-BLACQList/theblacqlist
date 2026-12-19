'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'

import { openMyStoresSheet, useMyStores } from '@/lib/marketplace/myStores/client'
import { hasPoint, nearPlace, orderStores, type MapStore } from '@/lib/marketplace/map/storeMap'

import { MAP_COPY } from './copy'
import { StoreSheet, type AddItem } from './StoreSheet'
import { useWide } from './useWide'

// =============================================================================
// Ticket 406: the product map. One shared map for the product page (217),
// Find It Near You (405) and the list results (407): a teardrop per store that
// has a wanted item, the shopper's stores filled, the rest hollow.
//
//   * Above it, "Near {place} · Change" (Change opens My Stores), or Pick Your
//     Stores when the shopper has none. It never asks for the shopper's
//     location.
//   * Under it, the map rule and (unless the page already says it) the stock
//     note.
//   * MapLibre loads only when the map scrolls near the screen, so a phone
//     that never reaches it never downloads it.
//   * Tapping a pin opens the store's sheet; nothing grows, bounces or flies.
//     Stores without a point stay off the map.
// =============================================================================

const Canvas = dynamic(() => import('./ProductMapCanvas').then((m) => m.ProductMapCanvas), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#f5f5f7] motion-reduce:animate-none" />,
})

/** True once the element comes within a screen of the viewport. */
function useNear<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: '100% 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  return [ref, near]
}

export interface ProductMapProps {
  stores: MapStore[]
  /** Add from the store sheet, for seller items. Without it the sheet shows no Add. */
  onAdd?: AddItem
  /** Show "Stock lists come from the brand…" under the map. Off where the page already says it. */
  stockNote?: boolean
  className?: string
  /** The map box's size and stickiness. */
  mapClassName?: string
  /**
   * From 1024px, where the store card sits: over the map's lower left, or
   * under it when the map is too narrow for a card not to cover the pins.
   */
  sheetPlacement?: 'over' | 'below'
}

export function ProductMap({
  stores,
  onAdd,
  stockNote = true,
  className = '',
  mapClassName = 'h-[300px]',
  sheetPlacement = 'over',
}: ProductMapProps) {
  const mine = useMyStores()
  const wide = useWide()
  const pickedIds = useMemo(() => mine.stores.map((s) => s.id), [mine.stores])
  const placed = useMemo(() => orderStores(stores, pickedIds).filter(hasPoint), [stores, pickedIds])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [boxRef, near] = useNear<HTMLDivElement>()
  const changeRef = useRef<HTMLButtonElement>(null)

  // A store that leaves the map closes its sheet.
  const selected = placed.find((s) => s.id === selectedId) ?? null
  const place = nearPlace(mine.stores)

  const close = useCallback(() => setSelectedId(null), [])
  // The pin focus returns to; kept past close, when selectedId is already null.
  const lastSelected = useRef<string | null>(null)
  const select = useCallback((id: string) => {
    lastSelected.current = id
    setSelectedId(id)
  }, [])
  const returnFocus = useCallback(() => {
    const id = lastSelected.current
    if (!id) return
    boxRef.current?.querySelector<HTMLElement>(`[data-store-id="${CSS.escape(id)}"] button`)?.focus()
  }, [boxRef])

  if (placed.length === 0) return null

  return (
    <div className={`min-w-0 ${className}`} data-testid="product-map">
      <p className="mb-2 flex flex-wrap items-center gap-x-1 font-body text-xs text-charcoal-soft">
        <MapPin className="size-3.5 shrink-0 text-brand-black" aria-hidden="true" />
        {place ? (
          <>
            <span>{MAP_COPY.near(place)}</span>
            <span aria-hidden="true">·</span>
            <button
              ref={changeRef}
              type="button"
              onClick={() => openMyStoresSheet(changeRef.current)}
              className="inline-flex min-h-[32px] items-center font-subhead font-semibold text-amber underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              {MAP_COPY.change}
            </button>
          </>
        ) : (
          <button
            ref={changeRef}
            type="button"
            onClick={() => openMyStoresSheet(changeRef.current)}
            className="inline-flex min-h-[32px] items-center font-subhead font-semibold text-amber underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            {MAP_COPY.pickYours}
          </button>
        )}
      </p>

      <div
        ref={boxRef}
        role="region"
        aria-label={MAP_COPY.region}
        data-testid="where-map"
        className={`relative overflow-hidden rounded-2xl ring-1 ring-charcoal/10 ${mapClassName}`}
      >
        {near ? (
          <Canvas stores={placed} selectedId={selected?.id ?? null} onSelect={select} />
        ) : (
          <div className="h-full w-full bg-[#f5f5f7]" />
        )}
        {wide && sheetPlacement === 'over' && (
          <StoreSheet store={selected} wide onClose={close} returnFocus={returnFocus} onAdd={onAdd} />
        )}
      </div>
      {wide && sheetPlacement === 'below' && (
        <StoreSheet store={selected} wide placement="below" onClose={close} returnFocus={returnFocus} onAdd={onAdd} />
      )}
      {!wide && <StoreSheet store={selected} wide={false} onClose={close} returnFocus={returnFocus} onAdd={onAdd} />}

      <p className="mt-2 font-body text-xs text-charcoal-soft">{MAP_COPY.rule}</p>
      {stockNote && <p className="font-body text-xs text-charcoal-soft">{MAP_COPY.stock}</p>}
    </div>
  )
}
