// Ticket 374: the weekly hours editor's starting week and its shortcut.
// Pure, so the client section and the tests share it.

export type Day = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'
export type DayHours = { open: string; close: string; closed: boolean }
export type WeeklyHours = Record<Day, DayHours>

export const DAYS: { key: Day; label: string }[] = [
  { key: 'monday', label: 'Mon' },
  { key: 'tuesday', label: 'Tue' },
  { key: 'wednesday', label: 'Wed' },
  { key: 'thursday', label: 'Thu' },
  { key: 'friday', label: 'Fri' },
  { key: 'saturday', label: 'Sat' },
  { key: 'sunday', label: 'Sun' },
]

const DEFAULT_DAY: DayHours = { open: '09:00', close: '17:00', closed: false }
const WEEKEND = new Set<Day>(['saturday', 'sunday'])
const WEEKDAYS_AFTER_MONDAY: Day[] = ['tuesday', 'wednesday', 'thursday', 'friday']

/** Ticket 374: true when nothing has been saved yet, so the rows are a guess. */
export function hoursUnsaved(existing: Partial<WeeklyHours> | null): boolean {
  return !existing || Object.keys(existing).length === 0
}

// Ticket 374: unsaved hours start as a typical week (weekdays 9 to 5, weekend
// closed) instead of 9 to 5 every day, and the section says they are not saved.
export function buildDefault(existing: Partial<WeeklyHours> | null): WeeklyHours {
  const out = {} as WeeklyHours
  for (const { key } of DAYS) {
    out[key] =
      existing?.[key] ?? { ...DEFAULT_DAY, closed: hoursUnsaved(existing) && WEEKEND.has(key) }
  }
  return out
}

/** Ticket 374: Tuesday to Friday take Monday's hours. The weekend is left alone. */
export function copyMondayToWeekdays(hours: WeeklyHours): WeeklyHours {
  const next = { ...hours }
  for (const day of WEEKDAYS_AFTER_MONDAY) next[day] = { ...hours.monday }
  return next
}
