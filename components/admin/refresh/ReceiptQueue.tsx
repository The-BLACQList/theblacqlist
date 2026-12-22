'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type RefObject,
} from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { BTN_APPROVE, BTN_DANGER, FIELD, TEXT_LINK } from '@/components/admin/refresh/buttons'
import { DecisionError, MoveBack, ReasonForm, useDecision } from '@/components/admin/refresh/Decide'
import { useDecisionToasts } from '@/components/admin/refresh/DecisionToasts'
import { QueueList } from '@/components/admin/refresh/QueueList'
import { Card } from '@/components/signed-in/kit/Card'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { approveReceiptAction } from '@/lib/actions/spend/approveReceipt'
import { rejectReceiptAction } from '@/lib/actions/spend/rejectReceipt'
import { afterThis, type ReceiptItem } from '@/lib/admin/receiptFacts'
import {
  FIX_REASON_MAX_LENGTH,
  OTHER_FIX_REASON,
  RECEIPT_FIX_REASONS,
} from '@/lib/spend/receipt-emails'

const WIDE = '(min-width: 1024px)'
const watchWide = (on: () => void) => {
  const m = window.matchMedia(WIDE)
  m.addEventListener('change', on)
  return () => m.removeEventListener('change', on)
}

/** The private link lasts 15 minutes, so a new one is asked for at 14. */
const RENEW = 14 * 60_000

type Opened = { id: string; url: string } | { id: string; error: string }

/** Asks for the shown receipt only. The list never opens a file nobody looks at. */
function useReceiptFile(id: string | null): Opened | null {
  const [file, setFile] = useState<Opened | null>(null)
  useEffect(() => {
    if (!id) return
    let live = true
    const load = async () => {
      let next: Opened
      try {
        const res = await fetch(`/api/receipts/${id}/signed-url`)
        const body = await res.json()
        next = res.ok
          ? { id, url: body.data.url }
          : {
              id,
              error:
                res.status === 404
                  ? 'This receipt no longer has a file attached.'
                  : "The file couldn't be opened. Please try again.",
            }
      } catch {
        next = { id, error: "The file couldn't be opened. Check your connection and try again." }
      }
      if (live) setFile(next)
    }
    void load()
    const timer = setInterval(() => void load(), RENEW)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [id])
  return file?.id === id ? file : null
}

function Photo({ url, alt }: { url: string; alt: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) {
    return (
      <p className="m-0 max-w-[32ch] text-center font-body text-base text-ink">
        This photo can&apos;t be shown here. Open it full size to see it.
      </p>
    )
  }
  return (
    // A signed link to a private file, so it stays out of the image cache.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      onError={() => setBroken(true)}
      className="h-80 w-60 max-w-full rounded-lg border border-[#85838A] bg-white object-contain"
    />
  )
}

/** One of the usual reasons, or the admin's own words. */
function RejectFields({ member }: { member: string }) {
  const id = useId()
  const [reason, setReason] = useState('')
  const select = useRef<HTMLSelectElement>(null)
  useEffect(() => select.current?.focus(), [])
  return (
    <>
      <div className="grid gap-1.5">
        <label htmlFor={id} className="font-subhead text-base font-semibold text-ink">
          Reason
        </label>
        <p id={`${id}-hint`} className="m-0 font-body text-sm text-charcoal">
          {member === 'a member' ? 'The member' : member} gets this reason and can fix the receipt.
        </p>
        <select
          ref={select}
          id={id}
          name="rejection_reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-describedby={`${id}-hint`}
          className={FIELD}
        >
          <option value="" disabled>
            Choose a Reason
          </option>
          {RECEIPT_FIX_REASONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
          <option value={OTHER_FIX_REASON}>Other</option>
        </select>
      </div>
      {reason === OTHER_FIX_REASON && (
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-other`} className="font-subhead text-base font-semibold text-ink">
            Your Reason
          </label>
          <input
            id={`${id}-other`}
            name="rejection_reason_other"
            type="text"
            required
            maxLength={FIX_REASON_MAX_LENGTH}
            className={FIELD}
          />
        </div>
      )}
    </>
  )
}

function Detail({
  item,
  file,
  heading,
  asking,
  setAsking,
  approve,
  reject,
  pending,
  error,
}: {
  item: ReceiptItem
  file: Opened | null
  heading: RefObject<HTMLHeadingElement | null>
  asking: boolean
  setAsking: (on: boolean) => void
  approve: () => void
  reject: (data: FormData) => void
  pending: boolean
  error: string | null
}) {
  const rejectRef = useRef<HTMLButtonElement>(null)
  const cancelled = useRef(false)
  useEffect(() => {
    if (asking || !cancelled.current) return
    cancelled.current = false
    rejectRef.current?.focus()
  }, [asking])
  const waiting = item.status === 'pending_review'
  const url = file && 'url' in file ? file.url : null
  const alt = `Receipt from ${item.place}, ${item.amount}, ${item.bought}`

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <div className="min-w-0">
          <h2
            ref={heading}
            id="receipt-title"
            tabIndex={-1}
            className="m-0 scroll-mt-20 break-words font-headline text-[20px] font-medium leading-[1.25] text-ink outline-none"
          >
            {item.place}
          </h2>
          <p className="m-0 mt-1 font-body text-base text-charcoal">
            {item.amount} · {item.bought} · from {item.member}
          </p>
        </div>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open Full Size: ${item.place} Receipt`}
            className={TEXT_LINK}
          >
            Open Full Size
          </a>
        )}
      </div>

      {(item.tags.length > 0 || !waiting) && (
        <div className="flex flex-wrap items-center gap-2">
          {!waiting && <StatusPill status={item.status} />}
          {item.tags.map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
        </div>
      )}

      <div className="flex min-h-[352px] items-center justify-center rounded-xl bg-[#F4F4F7] p-4">
        {!item.file ? (
          <p className="m-0 font-body text-base text-ink">No photo was sent with this receipt.</p>
        ) : file && 'error' in file ? (
          <p role="alert" className="m-0 max-w-[36ch] text-center font-body text-base text-ink">
            {file.error}
          </p>
        ) : !url ? (
          <p className="m-0 font-body text-base text-charcoal">Opening the receipt…</p>
        ) : item.file === 'pdf' ? (
          <p className="m-0 max-w-[36ch] text-center font-body text-base text-ink">
            This receipt is a PDF. Open it full size to read it.
          </p>
        ) : (
          <Photo key={url} url={url} alt={alt} />
        )}
      </div>

      {(item.first || item.note || item.reason) && (
        <div className="grid gap-2 font-body text-base text-charcoal">
          {item.first && <p className="m-0">First receipt from this member at this place.</p>}
          {item.note && <p className="m-0 break-words text-ink">Their note: {item.note}</p>}
          {item.reason && <p className="m-0 break-words text-ink">Reason: {item.reason}</p>}
        </div>
      )}
      <p className="m-0 font-subhead text-sm text-charcoal">Sent {item.sent}</p>

      {waiting && !item.listed && (
        <div className="grid justify-items-start gap-1">
          <p className="m-0 font-body text-base text-ink">
            This can&apos;t be counted until it&apos;s linked to a place on The BLACQList.
          </p>
          {item.addHref && (
            <Link href={item.addHref} className={TEXT_LINK}>
              Add {item.place} as a Listing
            </Link>
          )}
        </div>
      )}

      {waiting ? (
        <div
          data-sticky-bar=""
          className="grid gap-4 rounded-2xl border border-[#E7E6EB] bg-white p-4 shadow-[0_8px_24px_rgba(8,8,10,0.08)] lg:[@media(min-height:700px)]:sticky lg:[@media(min-height:700px)]:bottom-4"
        >
          <DecisionError error={error} />
          {asking ? (
            <ReasonForm
              pending={pending}
              onSubmit={reject}
              onCancel={() => {
                cancelled.current = true
                setAsking(false)
              }}
            >
              <RejectFields member={item.member} />
            </ReasonForm>
          ) : (
            <div className="flex flex-wrap items-center gap-3 max-lg:flex-col max-lg:items-stretch">
              <p className="m-0 min-w-0 flex-1 break-words lg:line-clamp-2 font-body text-base text-ink">
                <b className="font-semibold">{item.place}</b> · {item.amount}
              </p>
              {item.listed && (
                <button type="button" disabled={pending} onClick={approve} className={BTN_APPROVE}>
                  {pending ? 'Approving…' : 'Approve Receipt'}
                </button>
              )}
              <button
                ref={rejectRef}
                type="button"
                disabled={pending}
                onClick={() => setAsking(true)}
                className={BTN_DANGER}
              >
                Reject Receipt
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-3 border-t border-[#E7E6EB] pt-4">
          <p className="m-0 font-body text-base text-charcoal">
            {item.status === 'approved'
              ? 'This counts in The Collective. Moving it back takes it out until you decide again.'
              : 'Moving this back lets you decide again.'}
          </p>
          <MoveBack kind="receipt" id={item.id} from={item.status} place={item.place} />
        </div>
      )}
    </div>
  )
}

const HEAD =
  'border-b border-[#E7E6EB] px-5 py-2.5 font-subhead text-xs font-semibold uppercase tracking-[0.06em] text-charcoal'

/**
 * Ticket 428 (T07): the list on the left and one receipt beside it. On a phone,
 * choosing a row opens the receipt in place of the list, with a way back. The
 * chosen receipt is in the address, so Back and Refresh keep it.
 */
export function ReceiptQueue({
  items,
  caption,
  back,
}: {
  items: ReceiptItem[]
  caption: string
  back: string
}) {
  const path = usePathname()
  const params = useSearchParams()
  const wide = useSyncExternalStore(
    watchWide,
    () => window.matchMedia(WIDE).matches,
    () => false
  )
  const { decided } = useDecisionToasts()
  const { error, setError, pending, run } = useDecision()
  const [askingFor, setAskingFor] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const picked = items.find((i) => i.id === params.get('receipt'))
  const item = picked ?? items[0]
  const file = useReceiptFile(item?.file && (wide || picked) ? item.id : null)

  // The sticky bar never hides a focused control (rule 15).
  const bar = item?.status === 'pending_review'
  useEffect(() => {
    if (!bar) return
    const root = document.documentElement
    const was = root.style.scrollPaddingBottom
    root.style.scrollPaddingBottom = '112px'
    return () => {
      root.style.scrollPaddingBottom = was
    }
  }, [bar])

  if (!item) return null

  const hrefFor = (id: string | null) => {
    const next = new URLSearchParams(params)
    // The old look's result line has no place here.
    next.delete('result')
    if (id) next.set('receipt', id)
    else next.delete('receipt')
    const q = next.toString()
    return q ? `${path}?${q}` : path
  }
  const show = (id: string | null, how: 'push' | 'replace' = 'replace') => {
    setError(null)
    setAskingFor(null)
    window.history[how === 'push' ? 'pushState' : 'replaceState'](null, '', hrefFor(id))
  }
  const plainClick = (e: MouseEvent) =>
    e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
  const focusHeading = () =>
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'start' })
    })

  const leave = (approved: boolean) => {
    const next = afterThis(
      items.map((i) => i.id),
      item.id
    )
    show(next)
    decided(
      {
        kind: 'receipt',
        id: item.id,
        from: approved ? 'approved' : 'rejected',
        place: item.place,
        verb: approved ? 'Approved' : 'Rejected',
        rest: `, ${item.amount}. It moved to ${approved ? 'Approved' : 'Rejected'}.`,
        undo: approved ? 'Undo Approval' : 'Undo Rejection',
      },
      next
    )
  }
  const approve = () => {
    if (bar && item.listed) run(approveReceiptAction, { receipt_id: item.id }, () => leave(true))
  }
  const reject = (data: FormData) =>
    run(
      rejectReceiptAction,
      {
        receipt_id: item.id,
        rejection_reason: String(data.get('rejection_reason') ?? ''),
        rejection_reason_other: String(data.get('rejection_reason_other') ?? ''),
      },
      () => leave(false)
    )

  /** A key acts on the row that has the focus. If another is open, it opens first. */
  const onFocused = (act: () => void) => () => {
    const row = document.activeElement?.closest<HTMLElement>('[data-queue-row]')
    const id = row?.dataset.queueRow
    if (id && id !== item.id) show(id)
    else act()
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <QueueList
        className={picked ? 'max-lg:hidden' : ''}
        onMove={(id) => show(id)}
        focusInstead={() => heading.current}
        keys={{
          a: onFocused(approve),
          r: onFocused(() => {
            if (bar) setAskingFor(item.id)
          }),
        }}
      >
        <Card as="div" pad={false}>
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                <th scope="col" className={HEAD}>
                  Place
                </th>
                <th scope="col" className={`${HEAD} text-right`}>
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => {
                // On a phone nothing is chosen until a row is opened.
                const on = r.id === item.id
                return (
                  <tr
                    key={r.id}
                    data-queue-row={r.id}
                    className={`relative border-b border-[#E7E6EB] last:border-b-0 hover:bg-[#F4F4F7] ${on ? 'lg:bg-[#ECEBEF] lg:shadow-[inset_3px_0_0_#1D1C1D]' : ''}`}
                  >
                    <th scope="row" className="px-5 py-3 font-normal">
                      <span data-queue-open="">
                        <a
                          href={hrefFor(r.id)}
                          aria-current={on && (wide || picked) ? 'true' : undefined}
                          onClick={(e) => {
                            if (!plainClick(e)) return
                            e.preventDefault()
                            show(r.id, wide ? 'replace' : 'push')
                            if (!wide) focusHeading()
                          }}
                          className={`break-words rounded font-subhead text-base font-semibold text-ink after:absolute after:inset-0 after:content-[''] ${FOCUS_RING}`}
                        >
                          {r.place}
                        </a>
                      </span>
                      <span className="block font-subhead text-sm text-charcoal">
                        {r.bought} · {r.member}
                      </span>
                    </th>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-subhead text-base text-ink">
                      {r.amount}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      </QueueList>

      <div
        data-sticky-side=""
        className={`min-w-0 lg:sticky lg:top-4 ${picked ? '' : 'max-lg:hidden'}`}
      >
        <Card as="div">
          <a
            href={hrefFor(null)}
            onClick={(e) => {
              if (!plainClick(e)) return
              e.preventDefault()
              const id = item.id
              show(null)
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLElement>(`[data-queue-row="${id}"] [data-queue-open] a`)
                  ?.focus()
              )
            }}
            className={`${TEXT_LINK} mb-2 no-underline lg:hidden`}
          >
            <span aria-hidden="true" className="mr-1.5">
              ‹
            </span>
            {back}
          </a>
          <section aria-labelledby="receipt-title">
            <Detail
              key={item.id}
              item={item}
              file={file}
              heading={heading}
              asking={askingFor === item.id}
              setAsking={(on) => setAskingFor(on ? item.id : null)}
              approve={approve}
              reject={reject}
              pending={pending}
              error={error}
            />
          </section>
        </Card>
      </div>
    </div>
  )
}
