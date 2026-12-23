import Link from 'next/link'

import { ADMIN_PRIMARY } from '@/components/admin/adminClasses'
import { MK_LINK } from '@/components/admin/marketplace/look'
import { KIT_FIELD } from '@/components/admin/refresh/buttons'
import { FieldLabel, KIT_HINT, KIT_SLOT } from '@/components/admin/refresh/form'
import { FOCUS_RING } from '@/components/account/refresh/look'

/** Finds one Shop order by its reference, on Shop Orders and on Cases (227, 228, 432). */
export function OrderSearch({
  q,
  className = '',
  clearHref,
}: {
  q: string
  className?: string
  clearHref?: string
}) {
  return (
    <form
      className={`${className} flex flex-wrap items-end gap-3`}
      role="search"
      aria-label="Find an Order"
    >
      <div className={`${KIT_SLOT} w-full sm:w-72`}>
        <FieldLabel htmlFor="order-ref">Order Reference</FieldLabel>
        <p id="order-ref-hint" className={`mb-1.5 ${KIT_HINT}`}>
          Example: BQ-7K2M9QXA
        </p>
        <input
          id="order-ref"
          name="q"
          defaultValue={q}
          aria-label="Order Reference"
          aria-describedby="order-ref-hint"
          autoComplete="off"
          className={`border font-body uppercase focus:outline-none h-auto w-full ${KIT_FIELD}`}
        />
      </div>
      <button
        type="submit"
        className={`${ADMIN_PRIMARY} ${FOCUS_RING}`}
      >
        Find
      </button>
      {clearHref && q && (
        <Link
          href={clearHref}
          className={`${MK_LINK} self-end`}
        >
          Clear
        </Link>
      )}
    </form>
  )
}
