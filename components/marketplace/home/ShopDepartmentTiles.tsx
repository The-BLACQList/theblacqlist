// Track 3 (C base, B on top, founder 2026-12-15): Shop by Department on Shop
// Home. One tile per department in the bar's order, Fresh Near You included,
// so a shopper can see the whole Shop at a glance. Four across on a phone,
// eight on a computer.

import Link from 'next/link'
import {
  Baby,
  Briefcase,
  Carrot,
  HeartPulse,
  Shirt,
  ShoppingBasket,
  Sofa,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'

import { SHOPPER_DEPARTMENTS, shopperDepartmentLabel, type Department } from '@/lib/marketplace/departments'
import { departmentHref } from '@/lib/marketplace/shopItem'

import { DEPARTMENTS_ROW } from './copy'

export const DEPARTMENT_ICONS: Record<Department, LucideIcon> = {
  grocery_pantry: ShoppingBasket,
  produce_meat_seafood: Carrot,
  beauty_hair: Sparkles,
  clothing_shoes: Shirt,
  home_kitchen: Sofa,
  kids_baby: Baby,
  health_wellness: HeartPulse,
  services: Briefcase,
}

export function ShopDepartmentTiles() {
  return (
    <section aria-labelledby="shop-departments-heading" data-testid="shop-departments" className="flex flex-col gap-4">
      <h2 id="shop-departments-heading" className="font-headline text-xl text-brand-black md:text-2xl">
        {DEPARTMENTS_ROW.title}
      </h2>
      <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:gap-4 lg:grid-cols-8">
        {SHOPPER_DEPARTMENTS.map((d) => {
          const Icon = DEPARTMENT_ICONS[d]
          return (
            <li key={d}>
              <Link
                href={departmentHref(d)}
                className="group flex h-full flex-col items-center gap-2 rounded-2xl text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber sm:bg-white sm:px-2 sm:py-5 sm:ring-1 sm:ring-charcoal/10 sm:transition-shadow sm:hover:shadow-md"
              >
                <span className="flex size-14 items-center justify-center rounded-full bg-white ring-1 ring-charcoal/10 transition-colors group-hover:bg-brand-black sm:size-12 sm:bg-[#f3eee6] sm:ring-0">
                  <Icon className="size-6 text-brand-black transition-colors group-hover:text-gold" aria-hidden="true" />
                </span>
                <span className="font-body text-xs font-semibold leading-tight text-brand-black sm:text-sm [text-wrap:balance]">
                  {shopperDepartmentLabel(d)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
