'use client'

// Ticket 219: the cards on /account/lists, and what each one does.
//
//   * Shop This List Again: marks it shopped (a fresh snapshot for the next
//     Since line), puts its lines in the working list and opens Shop My List,
//     which runs the check against its own daily limit.
//   * Add List to Cart: the lines whose chosen item is a seller item that can
//     be bought now, through POST /api/cart/items one at a time. A chosen
//     item that can't is skipped, never added.
//   * Edit: name and the Weekly label. Delete: a confirm that traps focus
//     (Radix Dialog); Keep List returns focus to Delete, and after a delete
//     focus goes to the page heading.
//   * A save that waited on sign-in (Save This List while signed out) is
//     saved here, once.
//   * Ticket 364, habits flag on: New Since You Last Looked above the lists,
//     and Remind Me in Edit (a reorder email on the repeat day). Turning it
//     on also turns on Reorder Reminders on the Notifications page.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { ListChecks, Sparkles } from 'lucide-react'

import { browserTimezone } from '@/app/account/notifications/NotificationSwitches'

import { EmptyState as KitEmptyState } from '@/components/signed-in/kit/EmptyState'
import { Notice } from '@/components/signed-in/kit/Notice'
import { Switch } from '@/components/signed-in/kit/Switch'
import { useLookNew } from '@/components/signed-in/LookNew'
import { BTN_PRIMARY } from '@/components/signed-in/member/look'
import { N_BODY, N_DANGER, N_H2, N_HINT, N_INPUT, N_LABEL, N_LINK, N_NOTE, N_PRIMARY, N_SECONDARY } from '@/components/signed-in/shop/look'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { CART_PATH } from '@/lib/marketplace/cart/constants'
import { announceCartCount } from '@/lib/marketplace/cart/localCart'
import { shortDate } from '@/lib/marketplace/productPageShared'
import {
  DAY_NAMES,
  LISTS_COPY,
  SAVE_COPY,
  SAVED_LIST_NAME_MAX,
  sinceLine,
  takePendingSave,
  writeActiveList,
  type SavedListSummary,
} from '@/lib/marketplace/savedLists/shared'
import { writeWorkingList } from '@/lib/marketplace/workingList'
import { cn } from '@/lib/utils'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const primaryBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full bg-amber px-5 font-body text-sm font-semibold text-white hover:bg-brand-black disabled:opacity-60',
  focusRing
)
const smallBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full border border-charcoal/15 bg-white px-4 font-body text-sm font-semibold text-brand-black hover:border-amber disabled:opacity-60',
  focusRing,
  N_SECONDARY
)
const quietBtn = cn(
  'inline-flex min-h-[44px] items-center rounded-md px-2 font-body text-sm font-semibold text-charcoal-soft hover:text-brand-black',
  focusRing,
  N_LINK
)
const linkCls = cn('rounded-sm font-body text-sm font-semibold text-amber hover:text-brand-black', focusRing, N_LINK)
/** Rule 11: the page's one Primary is in the header, so a row's own action is secondary. */
const rowBtn = cn(primaryBtn, N_SECONDARY)
const dialogPrimary = cn(primaryBtn, N_PRIMARY)

type Note = { kind: 'ok' | 'error'; text: string } | null

async function call<T>(method: string, url: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const json = (await res.json().catch(() => null)) as { data?: T; error?: string; code?: string } | null
    if (res.ok && json?.data !== undefined) return { ok: true, data: json.data }
    return { ok: false, message: json?.code === 'FULL' ? SAVE_COPY.full : LISTS_COPY.failed }
  } catch {
    return { ok: false, message: LISTS_COPY.failed }
  }
}

export function SavedLists({
  initial,
  cueReady,
  cartReady,
  habitsOn = false,
}: {
  initial: SavedListSummary[] | null
  cueReady: boolean
  cartReady: boolean
  habitsOn?: boolean
}) {
  const router = useRouter()
  const lookNew = useLookNew()
  const [lists, setLists] = useState(initial)
  const [note, setNote] = useState<Note>(null)
  const [shown, setShown] = useState(initial)
  const pendingDone = useRef(false)

  // A refresh brings new lists from the server.
  if (shown !== initial) {
    setShown(initial)
    setLists(initial)
  }

  // A save that waited on sign-in.
  useEffect(() => {
    if (pendingDone.current) return
    pendingDone.current = true
    const pending = takePendingSave()
    if (!pending) return
    void call<{ list: { name: string } }>('POST', '/api/marketplace/lists', pending).then((r) => {
      setNote(r.ok ? { kind: 'ok', text: SAVE_COPY.saved(r.data.list.name) } : { kind: 'error', text: r.message })
      router.replace('/account/lists')
      router.refresh()
    })
  }, [router])

  if (lists === null) {
    if (lookNew) {
      return (
        <Notice tone="problem" title="Your Lists Didn’t Load" alert>
          Refresh to try again.
        </Notice>
      )
    }
    return (
      <p role="alert" className="font-body text-sm text-red-700">
        Your lists didn&apos;t load. Refresh to try again.
      </p>
    )
  }

  const status = (
    <p
      role="status"
      aria-live="polite"
      className={cn('font-body text-sm', note?.kind === 'error' ? 'text-red-700' : 'text-brand-black', note && 'mb-4', note && N_NOTE)}
      data-testid="saved-lists-status"
    >
      {note?.text ?? ''}
    </p>
  )

  if (lists.length === 0) {
    return (
      <>
        {status}
        {lookNew ? (
          <KitEmptyState
            title={LISTS_COPY.emptyTitle}
            body="Check your list with Shop My List, then choose Save This List to shop it again next week."
            actions={
              <Link href="/marketplace#shop-list" className={BTN_PRIMARY}>
                {LISTS_COPY.emptyAction}
              </Link>
            }
          />
        ) : (
        <EmptyState
          icon={ListChecks}
          heading={LISTS_COPY.emptyTitle}
          body={LISTS_COPY.emptyBody}
          action={{ label: LISTS_COPY.emptyAction, href: '/marketplace#shop-list' }}
        />
        )}
      </>
    )
  }

  const onDeleted = (list: SavedListSummary) => {
    setLists((ls) => (ls ?? []).filter((l) => l.id !== list.id))
    setNote({ kind: 'ok', text: LISTS_COPY.deleted(list.name) })
  }
  const onChanged = (id: string, patch: Partial<SavedListSummary>) =>
    setLists((ls) => (ls ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)))

  const fresh = habitsOn ? lists.filter((l) => (l.newSinceSeen ?? 0) > 0) : []

  return (
    <>
      {status}
      {fresh.length > 0 && (
        <section
          aria-labelledby="new-since-heading"
          className={cn('mb-4 rounded-2xl bg-amber/10 p-4 ring-1 ring-amber/30 look-new:ring-0', N_NOTE)}
          data-testid="new-since-strip"
        >
          <h2 id="new-since-heading" className={cn('flex items-center gap-2 font-subhead text-base font-semibold text-brand-black', N_H2)}>
            <Sparkles className="size-4 text-amber-700 look-new:text-ink" aria-hidden="true" />
            {LISTS_COPY.newSinceTitle}
          </h2>
          <ul className="mt-1 flex flex-col gap-0.5 font-body text-sm text-brand-black look-new:text-base look-new:text-ink">
            {fresh.map((l) => (
              <li key={l.id}>{LISTS_COPY.newSinceItem(l.name, l.newSinceSeen ?? 0)}</li>
            ))}
          </ul>
        </section>
      )}
      <ul
        className="grid gap-4 look-new:gap-0 look-new:divide-y look-new:divide-[#E7E6EB] look-new:rounded-2xl look-new:border look-new:border-[#E7E6EB] look-new:bg-white"
        data-testid="saved-lists"
      >
        {lists.map((list) => (
          <li key={list.id}>
            <ListCard
              list={list}
              cueReady={cueReady}
              cartReady={cartReady}
              habitsOn={habitsOn}
              onDeleted={onDeleted}
              onChanged={onChanged}
            />
          </li>
        ))}
      </ul>
    </>
  )
}

function ListCard({
  list,
  cueReady,
  cartReady,
  habitsOn,
  onDeleted,
  onChanged,
}: {
  list: SavedListSummary
  cueReady: boolean
  cartReady: boolean
  habitsOn: boolean
  onDeleted: (list: SavedListSummary) => void
  onChanged: (id: string, patch: Partial<SavedListSummary>) => void
}) {
  const router = useRouter()
  const lookNew = useLookNew()
  const headingId = useId()
  const [busy, setBusy] = useState<'shop' | 'cart' | null>(null)
  const [note, setNote] = useState<Note>(null)
  const [addedAny, setAddedAny] = useState(false)

  const lastShopped = list.lastShoppedAt ? shortDate(list.lastShoppedAt) : null
  const meta = [
    LISTS_COPY.itemCount(list.lines.length),
    lastShopped ? LISTS_COPY.lastShopped(lastShopped) : null,
    list.repeatDay !== null ? LISTS_COPY.weekly(list.repeatDay) : null,
    habitsOn && list.remind && list.repeatDay !== null ? LISTS_COPY.reminderOn : null,
  ].filter(Boolean)

  const shopAgain = async () => {
    setBusy('shop')
    setNote(null)
    const r = await call<{ list: { id: string; name: string; items: SavedListSummary['items'] } }>(
      'POST',
      `/api/marketplace/lists/${list.id}/shop`
    )
    if (!r.ok) {
      setBusy(null)
      setNote({ kind: 'error', text: r.message })
      return
    }
    writeWorkingList(r.data.list.items.map((i) => i.text))
    writeActiveList(r.data.list)
    router.push(cueReady ? `/marketplace/list?saved=${list.id}` : '/marketplace#shop-list')
  }

  const addToCart = async () => {
    setBusy('cart')
    setNote(null)
    setAddedAny(false)
    const r = await call<{ variantIds: string[]; notAvailable: number }>('GET', `/api/marketplace/lists/${list.id}/cart`)
    if (!r.ok) {
      setBusy(null)
      setNote({ kind: 'error', text: r.message })
      return
    }
    let added = 0
    let failed = 0
    for (const variantId of r.data.variantIds) {
      const res = await call<{ count: number | null }>('POST', '/api/cart/items', { variantId, quantity: 1 })
      if (res.ok) {
        added += 1
        announceCartCount(res.data.count ?? 0)
      } else failed += 1
    }
    setBusy(null)
    setAddedAny(added > 0)
    const skipped = r.data.notAvailable + failed
    const parts = [added > 0 ? LISTS_COPY.added(added) : LISTS_COPY.noneToAdd, skipped > 0 ? LISTS_COPY.skipped(skipped) : null]
    setNote({ kind: added > 0 ? 'ok' : 'error', text: parts.filter(Boolean).join(' ') })
  }

  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10 sm:p-5 look-new:ring-0"
      data-testid="saved-list"
    >
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="font-subhead text-lg font-semibold text-brand-black look-new:text-base look-new:text-ink">
          {list.name}
        </h2>
        <p className={cn('font-body text-sm text-charcoal-soft', N_HINT)} data-testid="saved-list-meta">
          {meta.join(' · ')}
        </p>
        {list.since && lastShopped && (
          <p className="font-body text-sm text-brand-black look-new:text-base look-new:text-ink" data-testid="saved-list-since">
            {sinceLine(lastShopped, list.since)}
          </p>
        )}
      </div>

      <details className="group">
        <summary className={cn('inline-flex min-h-[44px] cursor-pointer items-center rounded-md font-body text-sm font-semibold text-amber hover:text-brand-black', focusRing, N_LINK)}>
          {LISTS_COPY.seeItems}
          {lookNew && <span className="sr-only">, {list.name}</span>}
        </summary>
        <ul className="mt-1 flex flex-col gap-1 font-body text-sm text-brand-black look-new:m-0 look-new:list-none look-new:p-0 look-new:text-base look-new:text-ink" data-testid="saved-list-lines">
          {list.lines.map((line, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2">
              <span>{line.text}</span>
              {line.notAvailable && <span className={cn('text-xs text-charcoal-soft', N_HINT)}>{LISTS_COPY.notAvailable}</span>}
            </li>
          ))}
        </ul>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={rowBtn} disabled={busy !== null} onClick={() => void shopAgain()} data-testid="shop-again">
          {LISTS_COPY.shopAgain}
          {lookNew && <span className="sr-only">, {list.name}</span>}
        </button>
        {cartReady && list.sellerLines > 0 && (
          <button type="button" className={smallBtn} disabled={busy !== null} onClick={() => void addToCart()} data-testid="add-list-to-cart">
            {busy === 'cart' ? LISTS_COPY.adding : LISTS_COPY.addToCart}
            {lookNew && <span className="sr-only">, {list.name}</span>}
          </button>
        )}
        <div className="contents look-new:flex look-new:gap-2">
          <EditList list={list} habitsOn={habitsOn} onChanged={onChanged} />
          <DeleteList list={list} onDeleted={onDeleted} />
        </div>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={cn('font-body text-sm', note?.kind === 'error' ? 'text-red-700 look-new:text-[#9E2A2A]' : 'text-brand-black look-new:text-ink', 'look-new:text-base', !note && 'sr-only')}
      >
        {note?.text ?? ''}
        {addedAny && (
          <>
            {' '}
            <Link href={CART_PATH} className={linkCls}>
              {LISTS_COPY.viewCart}
            </Link>
          </>
        )}
      </p>
    </article>
  )
}

function EditList({
  list,
  habitsOn,
  onChanged,
}: {
  list: SavedListSummary
  habitsOn: boolean
  onChanged: (id: string, patch: Partial<SavedListSummary>) => void
}) {
  const lookNew = useLookNew()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(list.name)
  const [day, setDay] = useState<string>(list.repeatDay === null ? '' : String(list.repeatDay))
  const [remind, setRemind] = useState(list.remind)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const nameId = useId()
  const repeatId = useId()
  const noteId = useId()
  const remindId = useId()

  const reset = (next: boolean) => {
    setOpen(next)
    if (next) {
      setName(list.name)
      setDay(list.repeatDay === null ? '' : String(list.repeatDay))
      setRemind(list.remind)
      setError(null)
    }
  }

  const submit = async () => {
    setSaving(true)
    setError(null)
    const repeatDay = day === '' ? null : Number(day)
    const nextRemind = habitsOn && repeatDay !== null && remind
    const body = habitsOn
      ? { name: name.trim(), repeatDay, remind: nextRemind, timezone: browserTimezone() }
      : { name: name.trim(), repeatDay }
    const r = await call<{ list: { name: string }; remindEmail?: false }>('PATCH', `/api/marketplace/lists/${list.id}`, body)
    setSaving(false)
    if (!r.ok) return setError(r.message)
    onChanged(list.id, { name: r.data.list.name, repeatDay, remind: nextRemind })
    if (r.data.remindEmail === false) return setError(LISTS_COPY.remindEmailFailed)
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <button type="button" className={quietBtn} aria-label={`${LISTS_COPY.edit} ${list.name}`}>
          {LISTS_COPY.edit}
        </button>
      </DialogTrigger>
      <DialogContent className="p-5" data-look={lookNew ? 'new' : undefined}>
        <DialogHeader>
          <DialogTitle className={cn('text-lg', N_H2, 'look-new:pr-8')}>{LISTS_COPY.editTitle}</DialogTitle>
          <DialogDescription className="sr-only">{list.name}</DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor={nameId} className={cn('font-body text-sm font-semibold text-brand-black', N_LABEL)}>
              {SAVE_COPY.nameLabel}
            </label>
            <input
              id={nameId}
              value={name}
              maxLength={SAVED_LIST_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              className={cn('min-h-[44px] rounded-xl border border-charcoal/30 bg-white px-3 font-body text-base text-brand-black focus-visible:border-amber focus-visible:outline-2 focus-visible:outline-amber', N_INPUT)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={repeatId} className={cn('font-body text-sm font-semibold text-brand-black', N_LABEL)}>
              {LISTS_COPY.repeatLabel}
            </label>
            <select
              id={repeatId}
              value={day}
              onChange={(e) => setDay(e.target.value)}
              aria-describedby={noteId}
              className={cn('min-h-[44px] rounded-xl border border-charcoal/30 bg-white px-3 font-body text-base text-brand-black focus-visible:border-amber focus-visible:outline-2 focus-visible:outline-amber', N_INPUT)}
            >
              <option value="">{LISTS_COPY.noRepeat}</option>
              {DAY_NAMES.map((_, d) => (
                <option key={d} value={String(d)}>
                  {LISTS_COPY.weeklyOn(d)}
                </option>
              ))}
            </select>
            <p id={noteId} className={cn('font-body text-xs text-charcoal-soft', N_HINT)}>
              {habitsOn ? LISTS_COPY.repeatNoteRemind : LISTS_COPY.repeatNote}
            </p>
          </div>
          {habitsOn && day !== '' && lookNew && (
            <Switch
              id={remindId}
              label={LISTS_COPY.remindLabel}
              sub={LISTS_COPY.remindHint(Number(day))}
              checked={remind}
              onCheckedChange={setRemind}
              testId="remind-me"
            />
          )}
          {habitsOn && day !== '' && !lookNew && (
            <div className="flex items-start gap-3">
              <input
                id={remindId}
                type="checkbox"
                role="switch"
                checked={remind}
                onChange={(e) => setRemind(e.target.checked)}
                aria-describedby={`${remindId}-hint`}
                className="mt-0.5 size-5 shrink-0 accent-amber-gold"
                data-testid="remind-me"
              />
              <div className="min-w-0">
                <label htmlFor={remindId} className="font-body text-sm font-semibold text-brand-black">
                  {LISTS_COPY.remindLabel}
                </label>
                <p id={`${remindId}-hint`} className="font-body text-xs text-charcoal-soft">
                  {LISTS_COPY.remindHint(Number(day))}
                </p>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="font-body text-sm text-red-700 look-new:text-base look-new:text-[#9E2A2A]">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={smallBtn} onClick={() => setOpen(false)}>
              {LISTS_COPY.cancel}
            </button>
            <button type="submit" className={dialogPrimary} disabled={saving || name.trim() === ''}>
              {LISTS_COPY.saveChanges}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteList({ list, onDeleted }: { list: SavedListSummary; onDeleted: (list: SavedListSummary) => void }) {
  const lookNew = useLookNew()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const deleted = useRef(false)

  const confirm = async () => {
    setDeleting(true)
    setError(null)
    const r = await call<{ deleted: boolean }>('DELETE', `/api/marketplace/lists/${list.id}`)
    setDeleting(false)
    if (!r.ok) return setError(r.message)
    deleted.current = true
    setOpen(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setError(null)
      }}
    >
      <DialogTrigger asChild>
        <button type="button" className={quietBtn} aria-label={`${LISTS_COPY.delete} ${list.name}`} data-testid="delete-list">
          {LISTS_COPY.delete}
        </button>
      </DialogTrigger>
      <DialogContent
        className="p-5"
        data-look={lookNew ? 'new' : undefined}
        role="alertdialog"
        data-testid="delete-list-dialog"
        onCloseAutoFocus={(e) => {
          if (!deleted.current) return // Radix returns focus to Delete.
          // The card is gone: back to the list.
          e.preventDefault()
          const heading = document.getElementById('saved-lists-heading')
          if (heading) {
            heading.tabIndex = -1
            heading.focus()
          }
          onDeleted(list)
        }}
      >
        <DialogHeader>
          <DialogTitle className={cn('text-lg', N_H2, 'look-new:pr-8')}>{LISTS_COPY.deleteTitle(list.name)}</DialogTitle>
          <DialogDescription className={N_BODY}>{LISTS_COPY.deleteBody}</DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="mt-3 font-body text-sm text-red-700 look-new:text-base look-new:text-[#9E2A2A]">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className={smallBtn} onClick={() => setOpen(false)} data-testid="keep-list">
            {LISTS_COPY.keep}
          </button>
          <button
            type="button"
            className={cn(primaryBtn, 'bg-red-700 hover:bg-brand-black', N_DANGER)}
            disabled={deleting}
            onClick={() => void confirm()}
            data-testid="confirm-delete-list"
          >
            {LISTS_COPY.deleteConfirm}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
