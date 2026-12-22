import type { ReactElement } from 'react'

import { PIN_PATH } from '@/components/map/photoPin'

export interface LegendMarks {
  squares: boolean
  /** Which kinds of claimed pin are in view (ticket 439): gold with a logo, ink without. */
  logoPins?: boolean
  plainPins?: boolean
  dots: boolean
  groups: boolean
  landmarks: boolean
}

interface Item {
  key: string
  label: string
  swatch: ReactElement
}

/**
 * Desktop legend pill, bottom-left of the map. Ticket 244 (Calm Map): it lists
 * only the marks on screen right now, one shape per meaning. Text carries the
 * meaning; the swatches are decorative.
 */
export function MapLegend({ marks, refresh = false }: { marks: LegendMarks; refresh?: boolean }) {
  if (refresh) return <ClearLegend marks={marks} />
  const items: Item[] = []
  if (marks.squares)
    items.push({
      key: 'square',
      label: 'Claimed Business',
      // The teardrop of a claimed page (ticket 266), with its white circle.
      swatch: (
        <svg viewBox="0 0 44 54" className="h-[17px] w-[14px] overflow-visible">
          <path d={PIN_PATH} fill="var(--color-gold)" stroke="#fff" strokeWidth={1.5} />
          <circle cx={22} cy={21} r={11} fill="#fff" />
        </svg>
      ),
    })
  if (marks.dots)
    items.push({ key: 'dot', label: 'Business', swatch: <span className="size-2 rounded-full bg-ink/55" /> })
  if (marks.groups)
    items.push({
      key: 'group',
      label: 'Group',
      swatch: <span className="size-4 rounded-full border-[1.5px] border-ink bg-white" />,
    })
  if (marks.landmarks)
    items.push({
      key: 'landmark',
      label: 'Landmark',
      swatch: <span className="size-2.5 rotate-45 border border-ink bg-gold" />,
    })

  if (items.length === 0) return null
  return (
    <ul
      aria-label="Map legend"
      className="absolute bottom-8 left-4 z-20 m-0 flex list-none items-center gap-4 rounded-full bg-white px-4 py-2 text-[12.5px] text-ink shadow-[0_6px_20px_rgba(29,28,29,0.2)]"
    >
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-2">
          <span aria-hidden="true" className="flex items-center">
            {item.swatch}
          </span>
          {item.label}
        </li>
      ))}
    </ul>
  )
}

/** Discover refresh, 5A (ticket 439): only the marks in view, each drawn as the map draws it. */
function ClearLegend({ marks }: { marks: LegendMarks }) {
  const items: Item[] = []
  if (marks.squares)
    items.push({
      key: 'pin',
      label: 'Claimed Business',
      swatch: (
        <span className="flex items-center gap-1">
          {marks.logoPins && (
            <svg data-mark="logo-pin" viewBox="0 0 44 54" className="h-[21px] w-[17px] overflow-visible">
              <path d={PIN_PATH} fill="var(--color-gold)" stroke="var(--color-ink)" strokeWidth={4} />
              <circle cx={22} cy={21} r={13} fill="#fff" />
            </svg>
          )}
          {marks.plainPins && (
            <svg data-mark="plain-pin" viewBox="0 0 44 54" className="h-[21px] w-[17px] overflow-visible">
              <path d={PIN_PATH} fill="var(--color-ink)" />
            </svg>
          )}
        </span>
      ),
    })
  if (marks.dots)
    items.push({
      key: 'dot',
      label: 'Business',
      swatch: <span className="size-[13px] rounded-full border-[2.5px] border-white bg-ink bg-clip-padding shadow-[0_0_0_0.75px_var(--color-ink)]" />,
    })
  if (marks.groups)
    items.push({
      key: 'group',
      label: 'Group',
      swatch: <span className="size-[18px] rounded-full border-2 border-ink bg-white" />,
    })
  if (marks.landmarks)
    items.push({
      key: 'landmark',
      label: 'Landmark',
      swatch: <span className="mx-0.5 size-[11px] rotate-45 border-2 border-charcoal bg-white" />,
    })
  if (items.length === 0) return null
  return (
    <ul
      aria-label="Map legend"
      className="absolute bottom-8 left-4 z-20 m-0 flex max-w-[calc(100%-2rem)] list-none flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-white px-3.5 py-2.5 text-[13px] leading-5 text-ink shadow-[0_1px_6px_rgba(29,28,29,0.2)]"
    >
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-[7px]">
          <span aria-hidden="true" className="flex items-center">
            {item.swatch}
          </span>
          {item.label}
        </li>
      ))}
    </ul>
  )
}
