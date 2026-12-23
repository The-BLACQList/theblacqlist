'use client'

import { useRef, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'

import {
  deleteHoursOverrideAction,
  saveHoursOverrideAction,
  type HoursOverridesState,
} from '@/lib/actions/dashboard/hoursOverrides'
import {
  HOURS_OVERRIDE_LABEL_MAX,
  HOURS_OVERRIDE_MAX,
  HOURS_OVERRIDE_MAX_AHEAD_DAYS,
  formatOverrideDate,
  futureDateKey,
  localDateKey,
} from '@/lib/listings/hoursOverrides'
import { formatTime } from '@/lib/listings/openStatus'
import type { HoursOverride } from '@/types'
import { Card } from '@/components/signed-in/kit/Card'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { ErrorSummary, Field, FormSection, fieldClass } from '@/components/signed-in/kit/FormSection'
import { Notice } from '@/components/signed-in/kit/Notice'
import { Switch } from '@/components/signed-in/kit/Switch'
import { BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK } from '@/components/signed-in/member/look'

/**
 * Ticket 423: Special Hours on board v3. A "Coming Up" card lists the days
 * set, soonest first, each with one Edit. Under it, one form adds a day or
 * edits the one picked: Date, "Name for This Day · Optional" with its hint,
 * an "Open This Day?" switch, then Opens and Closes. Under 360px the two
 * times stack (U13). One Primary: "Add These Hours" or "Save Changes".
 * The save and remove actions are today's (ticket 196).
 */

interface Draft {
  /** The date as saved, when editing; null for a new one. */
  savedDate: string | null
  date: string
  open: boolean
  opens: string
  closes: string
  label: string
}

const BLANK: Draft = { savedDate: null, date: '', open: true, opens: '09:00', closes: '17:00', label: '' }

function hoursText(o: HoursOverride): string {
  if (o.closed) return 'Closed'
  return o.open && o.close ? `${formatTime(o.open)} to ${formatTime(o.close)}` : 'Hours Vary'
}

type FieldErrors = { date?: string; closes?: string }

export function SpecialHoursTool({ listingId, initial }: { listingId: string; initial: HoursOverride[] }) {
  const [items, setItems] = useState(initial)
  const [draft, setDraft] = useState<Draft>(BLANK)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failed, setFailed] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const dateRef = useRef<HTMLInputElement>(null)

  const today = localDateKey(new Date())
  const shown = items.filter((o) => o.date >= today)
  const editing = draft.savedDate !== null
  const canAdd = editing || shown.length < HOURS_OVERRIDE_MAX
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  function run(action: () => Promise<HoursOverridesState>) {
    setFailed(null)
    startTransition(async () => {
      const result = await action()
      if ('error' in result) {
        setFailed(result.error)
        return
      }
      setItems(result.items)
      setDraft(BLANK)
      setErrors({})
    })
  }

  function startEdit(o: HoursOverride) {
    setFailed(null)
    setErrors({})
    setDraft({
      savedDate: o.date,
      date: o.date,
      open: !o.closed,
      opens: o.open ?? '09:00',
      closes: o.close ?? '17:00',
      label: o.label ?? '',
    })
    requestAnimationFrame(() => dateRef.current?.focus())
  }

  function submit() {
    const next: FieldErrors = {}
    if (!draft.date) next.date = 'Choose a date.'
    if (draft.open && draft.opens && draft.closes && draft.closes <= draft.opens)
      next.closes = 'Closing time must be after opening.'
    setErrors(next)
    if (Object.keys(next).length) {
      requestAnimationFrame(() => document.getElementById('sh-errors')?.focus())
      return
    }
    const d = draft
    run(() =>
      saveHoursOverrideAction({
        listingId,
        date: d.date,
        closed: !d.open,
        open: d.open ? d.opens : null,
        close: d.open ? d.closes : null,
        label: d.label,
        previousDate: d.savedDate,
      })
    )
  }

  const summary = [
    errors.date && { id: 'sh-date', message: errors.date },
    errors.closes && { id: 'sh-closes', message: errors.closes },
  ].filter(Boolean) as { id: string; message: string }[]

  return (
    <>
      {shown.length > 0 ? (
        <Card
          title="Coming Up"
          titleId="sh-coming-up"
          sub={`${shown.length === 1 ? 'One day' : `${shown.length} days`} set.`}
        >
          <ul
            data-testid="special-hours-list"
            className="-mx-5 -mb-5 list-none divide-y divide-[#E7E6EB] border-t border-[#E7E6EB] p-0 md:-mx-6 md:-mb-6"
          >
            {shown.map((o) => {
              const what = o.label || formatOverrideDate(o.date)
              return (
                <li key={o.date} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 md:px-6">
                  <div className="flex min-w-0 flex-[1_1_160px] flex-col">
                    <time dateTime={o.date} className="font-subhead text-base font-semibold text-ink">
                      {formatOverrideDate(o.date)}
                    </time>
                    {o.label && <span className="font-body text-sm text-charcoal">{o.label}</span>}
                  </div>
                  <span className="font-subhead text-base font-semibold text-ink tabular-nums">{hoursText(o)}</span>
                  <button
                    type="button"
                    onClick={() => startEdit(o)}
                    disabled={isPending}
                    aria-label={`Edit ${what} Hours`}
                    className={`${TEXT_LINK} disabled:opacity-50`}
                  >
                    Edit
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      ) : (
        <EmptyState
          compact
          title="No Special Hours Yet"
          body="Add a day when you open late, close early or close for a holiday. Members see it on your page from 30 days before."
        />
      )}

      {canAdd ? (
        <FormSection
          id="sh-form"
          title={editing ? `Edit ${formatOverrideDate(draft.savedDate!)}` : 'Add Special Hours'}
          sub="For one day. Your usual hours come back the day after."
        >
          <form
            noValidate
            data-testid="special-hours-form"
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <ErrorSummary id="sh-errors" errors={summary} />
            <div className="grid gap-5 md:grid-cols-3 md:items-start">
              <Field id="sh-date" label="Date" error={errors.date}>
                {(p) => (
                  <input
                    {...p}
                    ref={dateRef}
                    type="date"
                    required
                    min={today}
                    max={futureDateKey(new Date(), HOURS_OVERRIDE_MAX_AHEAD_DAYS)}
                    value={draft.date}
                    onChange={(e) => set({ date: e.target.value })}
                    className={fieldClass(!!errors.date)}
                  />
                )}
              </Field>
              <Field
                id="sh-label"
                label="Name for This Day"
                optional
                hint="Shoppers see it next to the date, like Inventory Day."
              >
                {(p) => (
                  <input
                    {...p}
                    maxLength={HOURS_OVERRIDE_LABEL_MAX}
                    value={draft.label}
                    onChange={(e) => set({ label: e.target.value })}
                    className={fieldClass(false)}
                  />
                )}
              </Field>
              <div className="md:pt-1">
                <Switch
                  id="sh-open"
                  label="Open This Day?"
                  sub={draft.open ? 'Open, at the hours below.' : 'Closed all day.'}
                  checked={draft.open}
                  onCheckedChange={(on) => set({ open: on })}
                />
              </div>
            </div>
            {draft.open && (
              // U13, 469: under 400px each time takes its own line, or AM and PM are cut off.
              <div className="grid gap-5 min-[400px]:grid-cols-2 md:max-w-[480px]">
                <Field id="sh-opens" label="Opens">
                  {(p) => (
                    <input
                      {...p}
                      type="time"
                      required
                      value={draft.opens}
                      onChange={(e) => set({ opens: e.target.value })}
                      className={fieldClass(false)}
                    />
                  )}
                </Field>
                <Field id="sh-closes" label="Closes" error={errors.closes}>
                  {(p) => (
                    <input
                      {...p}
                      type="time"
                      required
                      value={draft.closes}
                      onChange={(e) => set({ closes: e.target.value })}
                      className={fieldClass(!!errors.closes)}
                    />
                  )}
                </Field>
              </div>
            )}
            {failed && (
              <Notice tone="problem" alert>
                {failed}
              </Notice>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={isPending} className={`${BTN_PRIMARY} disabled:opacity-60`}>
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {editing ? 'Save Changes' : 'Add These Hours'}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setDraft(BLANK)
                  setErrors({})
                  setFailed(null)
                }}
                className={`${BTN_SECONDARY} disabled:opacity-60`}
              >
                Cancel
              </button>
              {editing && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    run(() => deleteHoursOverrideAction({ listingId, date: draft.savedDate! }))
                  }
                  className={`${BTN_SECONDARY} disabled:opacity-60`}
                >
                  Remove This Day
                </button>
              )}
            </div>
          </form>
        </FormSection>
      ) : (
        <Notice>
          You can plan up to {HOURS_OVERRIDE_MAX} special days. Remove one to add another.
        </Notice>
      )}
    </>
  )
}
