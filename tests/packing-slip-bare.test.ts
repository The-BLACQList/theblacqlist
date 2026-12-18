import { describe, expect, it } from 'vitest'

import { isBareRoute } from '@/components/layout/chrome-gate'
import { isAssistantHiddenPath } from '@/lib/assistant/routes'
import { isHiddenPath } from '@/lib/tour/routes'
import { ORDER_DONE, isOrderDone } from '@/lib/marketplace/orders/done'

// Vetting piece 4: packing slips print with only the slip, and order forms
// leave a notice behind once they worked.
describe('bare packing slip pages', () => {
  it('drops the site header and footer on the gate and every slip page', () => {
    expect(isBareRoute('/coming-soon')).toBe(true)
    expect(isBareRoute('/packing-slip/3f1c2a9e-0000-4000-8000-000000000000')).toBe(true)
    expect(isBareRoute('/packing-slip/batch')).toBe(true)
  })

  it('stops at a path segment and keeps chrome elsewhere', () => {
    expect(isBareRoute('/packing-slips')).toBe(false)
    expect(isBareRoute('/coming-soon/x')).toBe(false)
    expect(isBareRoute('/dashboard/orders')).toBe(false)
    expect(isBareRoute('/')).toBe(false)
  })

  it('hides the tour rail, Report and Ask Cue on slips', () => {
    expect(isHiddenPath('/packing-slip/batch')).toBe(true)
    expect(isAssistantHiddenPath('/packing-slip/abc')).toBe(true)
    expect(isAssistantHiddenPath('/packing-slips')).toBe(false)
  })
})

describe('order done notice', () => {
  it('knows each form outcome and nothing else', () => {
    for (const key of Object.keys(ORDER_DONE)) expect(isOrderDone(key)).toBe(true)
    expect(isOrderDone('shipped')).toBe(true)
    expect(isOrderDone('toString')).toBe(false)
    expect(isOrderDone('')).toBe(false)
    expect(isOrderDone(null)).toBe(false)
    expect(ORDER_DONE.shipped).toBe('Marked Shipped. We Emailed the Shopper the Tracking Number.')
  })
})
