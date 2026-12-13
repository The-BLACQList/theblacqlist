'use client'

// Ticket 219: Save This List, on Shop My List's results (218).
//
//   * Signed in: name it, save it. Shopping a saved list again turns the
//     button into Update Saved List, which keeps the name and replaces the
//     lines and picks.
//   * Signed out (Q5 A, sign in only to save): the drawn prompt, with Create
//     Free Account, Sign In and Not Now. The list waits in this browser
//     (PENDING_SAVE_KEY) and /account/lists saves it once they're signed in.
//     The working list stays on the device the whole time.

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'

import {
  LISTS_PATH,
  PENDING_RETURN_PATH,
  SAVE_COPY,
  SAVED_LIST_NAME_MAX,
  dropStalePendingSave,
  writePendingSave,
  type ActiveList,
  type SavedListItem,
} from '@/lib/marketplace/savedLists/shared'
import { cn } from '@/lib/utils'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const primaryBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full bg-amber px-5 font-body text-sm font-semibold text-white hover:bg-brand-black disabled:opacity-60',
  focusRing
)
const smallBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full border border-charcoal/15 bg-white px-4 font-body text-sm font-semibold text-brand-black hover:border-amber',
  focusRing
)
const linkCls = cn('rounded-sm font-body text-sm font-semibold text-amber hover:text-brand-black', focusRing)

type Mode = 'idle' | 'naming' | 'prompt' | 'saving'

const nextParam = `next=${encodeURIComponent(PENDING_RETURN_PATH)}`

async function send(
  method: 'POST' | 'PATCH',
  url: string,
  body: unknown
): Promise<{ ok: true; name: string } | { ok: false; message: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const json = (await res.json().catch(() => null)) as {
      data?: { list?: { name: string } }
      error?: string
      code?: string
    } | null
    if (res.ok && json?.data?.list) return { ok: true, name: json.data.list.name }
    return { ok: false, message: json?.code === 'FULL' ? SAVE_COPY.full : SAVE_COPY.failed }
  } catch {
    return { ok: false, message: SAVE_COPY.failed }
  }
}

export function SaveListPanel({
  items,
  signedIn,
  active,
}: {
  items: SavedListItem[]
  signedIn: boolean
  active: ActiveList | null
}) {
  const [mode, setMode] = useState<Mode>('idle')
  const [name, setName] = useState<string>(SAVE_COPY.defaultName)
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const promptRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement>(null)
  const inputId = useId()

  // A save left over from a sign-in that never happened goes after a day.
  useEffect(() => dropStalePendingSave(), [])

  useEffect(() => {
    if (mode === 'naming') inputRef.current?.select()
    if (mode === 'prompt') promptRef.current?.focus()
  }, [mode])

  if (items.length === 0) return null

  const close = () => {
    setMode('idle')
    requestAnimationFrame(() => openerRef.current?.focus())
  }

  const save = async () => {
    setMode('saving')
    setResult(null)
    const r = active
      ? await send('PATCH', `/api/marketplace/lists/${active.id}`, { items })
      : await send('POST', '/api/marketplace/lists', { name: name.trim() || SAVE_COPY.defaultName, items })
    setMode('idle')
    setResult(
      r.ok
        ? { kind: 'ok', text: active ? SAVE_COPY.updated(r.name) : SAVE_COPY.saved(r.name) }
        : { kind: 'error', text: r.message }
    )
  }

  const keepForSignIn = () => writePendingSave({ name: SAVE_COPY.defaultName, items })

  return (
    <section aria-label={SAVE_COPY.save} className="flex flex-col gap-3" data-testid="save-list">
      {mode !== 'naming' && mode !== 'prompt' && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            ref={openerRef}
            type="button"
            className={smallBtn}
            disabled={mode === 'saving'}
            data-testid="save-list-button"
            onClick={() => {
              setResult(null)
              if (!signedIn) setMode('prompt')
              else if (active) void save()
              else setMode('naming')
            }}
          >
            {mode === 'saving' ? SAVE_COPY.saving : active ? SAVE_COPY.update : SAVE_COPY.save}
          </button>
          <p
            role="status"
            aria-live="polite"
            className={cn('font-body text-sm', result?.kind === 'error' ? 'text-red-700' : 'text-brand-black')}
          >
            {result?.text}
            {result?.kind === 'ok' && (
              <>
                {' '}
                <Link href={LISTS_PATH} className={linkCls}>
                  {SAVE_COPY.seeLists}
                </Link>
              </>
            )}
          </p>
        </div>
      )}

      {mode === 'naming' && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close()
          }}
        >
          <div className="flex min-w-[220px] flex-1 flex-col gap-1">
            <label htmlFor={inputId} className="font-body text-sm font-semibold text-brand-black">
              {SAVE_COPY.nameLabel}
            </label>
            <input
              ref={inputRef}
              id={inputId}
              value={name}
              maxLength={SAVED_LIST_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[44px] rounded-xl border border-charcoal/30 bg-white px-3 font-body text-base text-brand-black focus-visible:border-amber focus-visible:outline-2 focus-visible:outline-amber"
            />
          </div>
          <button type="submit" className={primaryBtn} disabled={name.trim() === ''}>
            {SAVE_COPY.saveNow}
          </button>
          <button type="button" className={smallBtn} onClick={close}>
            {SAVE_COPY.cancel}
          </button>
        </form>
      )}

      {mode === 'prompt' && (
        <div
          ref={promptRef}
          tabIndex={-1}
          role="group"
          aria-labelledby="save-list-signin-title"
          data-testid="save-list-signin"
          className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10 focus-visible:outline-2 focus-visible:outline-amber"
          onKeyDown={(e) => {
            if (e.key === 'Escape') close()
          }}
        >
          <h2 id="save-list-signin-title" className="font-subhead text-base font-semibold text-brand-black">
            {SAVE_COPY.signInTitle}
          </h2>
          <p className="font-body text-sm text-charcoal-soft">{SAVE_COPY.signInBody(items.length)}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={`/sign-up?${nextParam}`} className={primaryBtn} onClick={keepForSignIn}>
              {SAVE_COPY.createAccount}
            </Link>
            <Link href={`/sign-in?${nextParam}`} className={smallBtn} onClick={keepForSignIn}>
              {SAVE_COPY.signIn}
            </Link>
            <button type="button" className={cn(linkCls, 'min-h-[44px] px-2')} onClick={close}>
              {SAVE_COPY.notNow}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
