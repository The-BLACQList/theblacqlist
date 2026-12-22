import Link from 'next/link'

import { ADMIN_PRIMARY } from '@/components/admin/adminClasses'
import { MK_LINK } from '@/components/admin/marketplace/look'
import { NEW_FIELD } from '@/components/admin/refresh/buttons'
import { NewLabel, NEW_HINT, NEW_NO_EXAMPLE, NEW_SLOT } from '@/components/admin/refresh/form'
import { FOCUS_RING } from '@/components/account/refresh/look'

/** Finds one Shop order by its reference, on Shop Orders and on Cases (227, 228, 432). */
export function OrderSearch({
  q,
  placeholder,
  className = '',
  clearHref,
}: {
  q: string
  /** Today's placeholder. The new look shows a label and an example instead. */
  placeholder: string
  className?: string
  clearHref?: string
}) {
  return (
    <form
      className={`${className} flex gap-2 look-new:flex-wrap look-new:items-end look-new:gap-3`}
      role="search"
      aria-label="Find an Order"
    >
      <div className={`${NEW_SLOT} look-new:w-full look-new:sm:w-72`}>
        <NewLabel htmlFor="order-ref">Order Reference</NewLabel>
        <p id="order-ref-hint" className={`mb-1.5 hidden look-new:block ${NEW_HINT}`}>
          Example: BQ-7K2M9QXA
        </p>
        <input
          id="order-ref"
          name="q"
          defaultValue={q}
          placeholder={placeholder}
          aria-label="Order Reference"
          aria-describedby="order-ref-hint"
          autoComplete="off"
          className={`h-10 w-64 rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm uppercase focus:border-amber-gold focus:outline-none look-new:h-auto look-new:w-full ${NEW_FIELD} ${NEW_NO_EXAMPLE}`}
        />
      </div>
      <button
        type="submit"
        className={`h-10 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold ${ADMIN_PRIMARY} ${FOCUS_RING}`}
      >
        Find
      </button>
      {clearHref && q && (
        <Link
          href={clearHref}
          className={`self-center font-subhead text-sm text-charcoal hover:underline ${MK_LINK} look-new:self-end`}
        >
          Clear
        </Link>
      )}
    </form>
  )
}
