import { describe, expect, it } from 'vitest'

import { buildDefault, copyMondayToWeekdays, hoursUnsaved } from '@/lib/listings/hoursDraft'
import { openClaimNames } from '@/lib/jobs/postingReadiness'

describe('hours editor start (374)', () => {
  it('starts unsaved hours as weekdays 9 to 5 with the weekend closed', () => {
    const week = buildDefault(null)
    expect(hoursUnsaved(null)).toBe(true)
    expect(hoursUnsaved({})).toBe(true)
    expect(week.monday).toEqual({ open: '09:00', close: '17:00', closed: false })
    expect(week.friday.closed).toBe(false)
    expect(week.saturday.closed).toBe(true)
    expect(week.sunday.closed).toBe(true)
  })

  it('keeps saved days as they are, and fills missing ones as open', () => {
    const saved = { saturday: { open: '10:00', close: '14:00', closed: false } }
    const week = buildDefault(saved)
    expect(hoursUnsaved(saved)).toBe(false)
    expect(week.saturday).toEqual(saved.saturday)
    expect(week.sunday.closed).toBe(false)
  })

  it('copies Monday to Tuesday through Friday only', () => {
    const week = buildDefault(null)
    week.monday = { open: '07:30', close: '19:00', closed: false }
    const next = copyMondayToWeekdays(week)
    for (const day of ['tuesday', 'wednesday', 'thursday', 'friday'] as const) {
      expect(next[day]).toEqual(week.monday)
      expect(next[day]).not.toBe(week.monday)
    }
    expect(next.saturday).toEqual(week.saturday)
    expect(week.tuesday.open).toBe('09:00')
  })
})

describe('claims in review (374)', () => {
  it('lists the business names on open claims, skipping blanks', () => {
    expect(
      openClaimNames([
        { listings: { name: 'Sweet Bakery' } },
        { listings: [{ name: ' Corner Books ' }] },
        { listings: null },
        { listings: { name: '' } },
      ])
    ).toEqual(['Sweet Bakery', 'Corner Books'])
  })
})
