// Shop round 2 (founder 2026-12-15): fresh food is closed to sellers.

import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { DepartmentTypeFields } from '@/components/marketplace/DepartmentTypeFields'
import { PRODUCT_DEPARTMENTS } from '@/lib/marketplace/departments'
import {
  FRESH_FOOD_ERROR,
  FRESH_FOOD_NOTE,
  SELLER_DEPARTMENTS,
  isClosedToSellers,
} from '@/lib/marketplace/prohibited'
import { productSaveSchema } from '@/lib/marketplace/productSchema'
import { restrictedWordFlags } from '@/lib/marketplace/restricted'

const LISTING = '11111111-1111-4111-8111-111111111111'

const form = (over: Record<string, string> = {}) => ({
  listing_id: LISTING,
  intent: 'draft',
  product_kind: 'physical',
  name: 'Smoked Turkey Wings',
  department: 'grocery_pantry',
  product_type: 'Pantry Staples',
  options: '[]',
  variants: JSON.stringify([
    { option1_value: null, price: '12', stock_mode: 'tracked', quantity: 3, is_active: true, looks_different: false },
  ]),
  return_policy_days: '30',
  ...over,
})

describe('closed departments', () => {
  it('closes Produce, Meat & Seafood and keeps packaged food open', () => {
    expect(isClosedToSellers('produce_meat_seafood')).toBe(true)
    expect(isClosedToSellers('grocery_pantry')).toBe(false)
    expect(SELLER_DEPARTMENTS).not.toContain('produce_meat_seafood')
    expect(SELLER_DEPARTMENTS).toContain('grocery_pantry')
    expect(SELLER_DEPARTMENTS.length).toBe(PRODUCT_DEPARTMENTS.length - 1)
  })

  it('refuses a seller product in the fresh department', () => {
    const out = productSaveSchema.safeParse(form({ department: 'produce_meat_seafood', product_type: 'Meat & Poultry' }))
    expect(out.success).toBe(false)
    if (!out.success) {
      const issue = out.error.issues.find((i) => i.path[0] === 'department')
      expect(issue?.message).toBe(FRESH_FOOD_ERROR)
    }
  })

  it('still saves packaged food', () => {
    expect(productSaveSchema.safeParse(form()).success).toBe(true)
  })
})

describe('department picker', () => {
  it('offers the seller departments and shows the note', () => {
    const html = renderToStaticMarkup(
      createElement(DepartmentTypeFields, {
        errors: {},
        departments: SELLER_DEPARTMENTS,
        note: FRESH_FOOD_NOTE,
        defaultDepartment: 'produce_meat_seafood',
        defaultType: 'Seafood',
      })
    )
    expect(html).not.toContain('value="produce_meat_seafood"')
    expect(html).toContain('value="grocery_pantry"')
    expect(html).toContain('data-department-note')
    // A product saved in a closed department starts blank.
    expect(html).not.toMatch(/<option value="grocery_pantry" selected/)
    expect(html).toContain('Choose a department first')
  })

  it('keeps every department for the directory', () => {
    const html = renderToStaticMarkup(createElement(DepartmentTypeFields, { errors: {} }))
    expect(html).toContain('value="produce_meat_seafood"')
    expect(html).not.toContain('data-department-note')
  })
})

describe('new flag words', () => {
  it.each([
    ['Red Wine Gift Box', ['alcohol']],
    ['Craft Beer Sampler', ['alcohol']],
    ['Hemp Seed Oil', ['hemp']],
    ['Hand Rolled Cigars', ['tobacco']],
    ['Raw Milk, Half Gallon', ['fresh food']],
    ['Fresh Shrimp by the Pound', ['fresh food']],
    ['Beef Jerky, Peppered', []],
    ['Dried Fish Seasoning', []],
  ])('%s → %j', (name, flags) => {
    expect(restrictedWordFlags(name, null)).toEqual(flags)
  })
})
