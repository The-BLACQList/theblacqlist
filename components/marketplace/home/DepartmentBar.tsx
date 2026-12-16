'use client'

// Ticket 215: the department bar under the header on every Shop page. It
// scrolls sideways with no scrollbar (the page itself never does), and the
// department you're in carries aria-current. Track 3: fresh food sits near the
// end as Fresh Near You, since it's where to buy, not something sold here.

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { ALL_DEPARTMENTS, SHOPPER_DEPARTMENTS, shopperDepartmentLabel, type Department } from '@/lib/marketplace/departments'
import { departmentHref } from '@/lib/marketplace/shopItem'
import { cn } from '@/lib/utils'

/** The department a Shop path belongs to, if any. */
export function activeDepartment(pathname: string | null): Department | null {
  if (!pathname) return null
  if (pathname === '/marketplace/services' || pathname.startsWith('/marketplace/services/')) return 'services'
  const m = /^\/marketplace\/d\/([^/?#]+)/.exec(pathname)
  const slug = m?.[1]
  if (!slug) return null
  return (ALL_DEPARTMENTS as readonly string[]).includes(slug) ? (slug as Department) : null
}

export function DepartmentBar({ className }: { className?: string }) {
  const active = activeDepartment(usePathname())
  return (
    <nav
      aria-label="Departments"
      data-testid="department-bar"
      className={cn(
        'min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
    >
      <ul className="flex w-max items-center gap-0.5 px-1 py-1">
        {SHOPPER_DEPARTMENTS.map((d) => {
          const current = d === active
          return (
            <li key={d}>
              <Link
                href={departmentHref(d)}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full px-3 font-body text-sm font-medium text-brand-black transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber',
                  current && 'bg-brand-black text-white hover:bg-brand-black'
                )}
              >
                {shopperDepartmentLabel(d)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
