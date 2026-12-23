'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSaveLabel } from './SaveLabel'
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { updateListingContentAction } from '@/lib/actions/dashboard/updateListingContent'
import { CollectiveSubmit, useSectionSave } from '@/components/listings/finish/ProfileSave'

import {
  DAYS,
  buildDefault,
  copyMondayToWeekdays,
  hoursUnsaved,
  type Day,
  type DayHours,
  type WeeklyHours,
} from '@/lib/listings/hoursDraft'

interface Props {
  listingId: string
  hours: Partial<WeeklyHours> | null
}

export function HoursSection({ listingId, hours: initialHours }: Props) {
  const [hours, setHours] = useState<WeeklyHours>(() => buildDefault(initialHours))
  const unsaved = hoursUnsaved(initialHours)
  const {
    state,
    pending: isPending,
    collective,
    formProps,
    saveNow,
  } = useSectionSave({
    id: 'hours',
    label: 'Hours',
    action: updateListingContentAction,
  })
  const saveLabel = useSaveLabel('Save hours')

  function setDay(day: Day, patch: Partial<DayHours>) {
    setHours((prev) => ({ ...prev, [day]: { ...prev[day], ...patch } }))
  }

  return (
    <div className="rounded-xl border border-charcoal/10 bg-white">
      <div className="px-5 py-4 border-b border-charcoal/8">
        <h2 className="font-headline text-base text-brand-black">Hours</h2>
        <p className="font-body text-xs text-charcoal-soft mt-0.5">
          Set your weekly hours. These appear on your public page.
        </p>
        <p className="font-body text-xs text-charcoal-soft mt-1">
          Closed for a holiday or open late one day?{' '}
          <Link
            href={`/dashboard/pages/${listingId}/special-hours`}
            className="font-semibold text-brand-black underline underline-offset-2"
          >
            Set Special Hours
          </Link>
        </p>
        {unsaved && (
          <p className="font-body text-xs text-amber mt-1" data-hours-unsaved="">
            {saveNow
              ? 'Not saved yet. These are sample hours. Change them to yours, or save them as they are.'
              : 'Not saved yet. These are sample hours, so change them to yours and save.'}
          </p>
        )}
        {/* Ticket 400: in the profile editor the Save bar only saves changes,
            so sample hours that already match need their own button. */}
        {unsaved && saveNow && (
          <button
            type="button"
            onClick={saveNow}
            data-hours-save-as-is=""
            className="mt-2 inline-flex items-center rounded-lg px-4 font-subhead text-sm font-bold bg-ground text-white hover:bg-ink h-11"
          >
            Save These Hours
          </button>
        )}
      </div>

      <form {...formProps} className="px-5 py-4 space-y-3">
        <input type="hidden" name="listing_id" value={listingId} />
        <input type="hidden" name="hours" value={JSON.stringify(hours)} />

        <div className="space-y-2">
          {DAYS.map(({ key, label }) => {
            const day = hours[key]
            return (
              <div key={key} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="font-subhead text-xs font-semibold text-charcoal-soft w-7 shrink-0">
                  {label}
                </span>

                <label className="flex items-center gap-1.5 cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={day.closed}
                    onChange={(e) => setDay(key, { closed: e.target.checked })}
                    aria-label={`Mark ${label} as closed`}
                    className="size-3.5 accent-charcoal"
                  />
                  <span className="font-body text-xs text-charcoal-soft">Closed</span>
                </label>

                {!day.closed && (
                  // 469: under 390px two times side by side cut off AM and PM,
                  // so each takes its own line, named.
                  <div className="flex w-full min-w-0 items-center gap-2 pb-2 max-[390px]:grid max-[390px]:grid-cols-[3.25rem_1fr] sm:w-auto sm:pb-0">
                    <span aria-hidden="true" className="hidden font-body text-xs text-charcoal-soft max-[390px]:block">
                      Opens
                    </span>
                    <input
                      type="time"
                      value={day.open}
                      onChange={(e) => setDay(key, { open: e.target.value })}
                      aria-label={`${label} opening time`}
                      className="min-h-11 min-w-0 flex-1 px-2 py-1.5 sm:w-36 sm:flex-none rounded-lg border border-charcoal/20 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
                    />
                    <span className="font-body text-xs text-charcoal-faint max-[390px]:hidden">–</span>
                    <span aria-hidden="true" className="hidden font-body text-xs text-charcoal-soft max-[390px]:block">
                      Closes
                    </span>
                    <input
                      type="time"
                      value={day.close}
                      onChange={(e) => setDay(key, { close: e.target.value })}
                      aria-label={`${label} closing time`}
                      className="min-h-11 min-w-0 flex-1 px-2 py-1.5 sm:w-36 sm:flex-none rounded-lg border border-charcoal/20 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => setHours(copyMondayToWeekdays)}
          className="inline-flex min-h-[44px] items-center font-subhead text-sm font-semibold text-amber hover:underline"
        >
          Copy Monday to Weekdays
        </button>

        {state && 'error' in state && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2"
          >
            <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-red-700">{state.error}</p>
          </div>
        )}
        {!collective && state && 'success' in state && (
          <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2">
            <CheckCircle className="size-4 text-green-600 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-green-700">Hours saved.</p>
          </div>
        )}

        {collective ? (
          <CollectiveSubmit />
        ) : (
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 px-5 rounded-lg font-subhead font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors bg-ground text-white hover:bg-ink h-11"
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Saving…' : saveLabel}
            </button>
          </div>
        )}
      </form>
    </div>
  )
}
