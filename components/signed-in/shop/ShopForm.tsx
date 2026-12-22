'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/navigation'
import { CircleAlert, Loader2 } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { PHOTOS_MAX, shrink } from '@/components/marketplace/orders/ProtectionForms'
import { ErrorSummary, Field, fieldClass } from '@/components/signed-in/kit/FormSection'
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/shop/buttons'
import { ORDER_DONE_PARAM, type OrderDone } from '@/lib/marketplace/orders/done'

/**
 * Ticket 430 (Signed-In Refresh): one short form on a Shop order or case, in
 * the new look. It sends the same fields to the same actions as today's
 * PartForm and ActionForm; what changes is the kit's fields, and one error
 * style (rule 27): the field that is wrong says so under itself and takes
 * focus, two or more also get the summary, and what the person typed stays.
 */

type State = { ok: true; message?: string } | { ok?: false; error: string } | null
type Action = (prev: never, fd: FormData) => Promise<State>

/** Field id to what is wrong with it. */
export type FieldErrors = Record<string, string>

export function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 font-subhead text-base text-[#9E2A2A]">
      <CircleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}

export function ShopForm({
  action,
  hidden,
  submit,
  item,
  pendingLabel,
  quiet = false,
  danger = false,
  again = false,
  confirm,
  note,
  check,
  photos = false,
  done,
  children,
  testId,
}: {
  action: Action
  hidden: Record<string, string>
  submit: string
  /** What the button acts on, when the form repeats on a page. */
  item?: string
  pendingLabel?: string
  /** Secondary: it is not the one thing to do here (rule 11). */
  quiet?: boolean
  /** It deletes something: the Danger outline (rule 9). */
  danger?: boolean
  /** A setting, saved as often as they like: it stays open after it worked. */
  again?: boolean
  /** Asked before sending, for the buttons that can't be undone. */
  confirm?: string
  /** What happens on submit, said right by the button. */
  note?: string
  /** What is wrong, by field id. Nothing is sent until it is empty. */
  check?: (fd: FormData) => FieldErrors
  /** Shrinks the `photos` files before sending. */
  photos?: boolean
  /** The notice the page shows once this worked (DoneNotice). */
  done?: OrderDone
  children?: (errors: FieldErrors) => ReactNode
  testId: string
}) {
  const router = useRouter()
  const noteId = useId()
  const ref = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const run = async (prev: State, fd: FormData): Promise<State> => {
    const res = await (action as (p: State, f: FormData) => Promise<State>)(prev, fd)
    if (done && res && 'ok' in res && res.ok) {
      const url = new URL(window.location.href)
      url.searchParams.set(ORDER_DONE_PARAM, done)
      router.replace(`${url.pathname}${url.search}`, { scroll: false })
    }
    return res
  }
  const [state, dispatch, pending] = useActionState(run, null)
  const worked = !!state && 'ok' in state && state.ok === true
  const waiting = pending || busy
  const locked = waiting || (worked && !again)
  const list = Object.entries(errors).map(([id, message]) => ({ id, message }))

  useEffect(() => {
    if (Object.keys(errors).length === 0) return
    ref.current
      ?.querySelector<HTMLElement>(
        '[data-kit="error-summary"], [aria-invalid="true"], [data-invalid="true"]'
      )
      ?.focus()
  }, [errors])

  return (
    <form
      ref={ref}
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const wrong = check?.(fd) ?? {}
        setErrors(wrong)
        if (Object.keys(wrong).length > 0) return
        if (confirm && !window.confirm(confirm)) return
        if (photos) {
          setBusy(true)
          const files = fd
            .getAll('photos')
            .filter((f): f is File => f instanceof File && f.size > 0)
          fd.delete('photos')
          for (const f of files.slice(0, PHOTOS_MAX)) fd.append('photos', await shrink(f))
          setBusy(false)
        }
        startTransition(() => dispatch(fd))
      }}
      className="grid gap-4"
      aria-busy={waiting}
      data-testid={testId}
      data-pending={waiting ? 'true' : undefined}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {list.length > 1 && <ErrorSummary id={`${testId}-errors`} errors={list} />}
      {children && (
        <fieldset
          disabled={locked}
          className="m-0 grid min-w-0 gap-4 border-0 p-0 disabled:opacity-60"
        >
          {children(errors)}
        </fieldset>
      )}
      <div className="grid gap-3">
        <div>
          <button
            type="submit"
            disabled={locked}
            aria-describedby={note ? noteId : undefined}
            className={`${danger ? BTN_DANGER : quiet ? BTN_SECONDARY : BTN_PRIMARY} disabled:opacity-60`}
            data-testid={`${testId}-submit`}
          >
            {waiting && (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {waiting ? (pendingLabel ?? submit) : submit}
            {item && <span className="sr-only">, {item}</span>}
          </button>
        </div>
        {note && (
          <p
            id={noteId}
            className="font-body text-base text-charcoal"
            data-testid={`${testId}-note`}
          >
            {note}
          </p>
        )}
        {state && 'error' in state && <FormError>{state.error}</FormError>}
        {worked && state.message && !waiting && (
          <p role="status" className="font-body text-base text-ink" data-testid={`${testId}-saved`}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  )
}

/** The photos a shopper or a seller can add to a case. */
export function PhotosField({ id }: { id: string }) {
  return (
    <Field id={id} label="Photos" hint={`Up to ${PHOTOS_MAX}.`} optional>
      {(p) => (
        <input
          {...p}
          type="file"
          name="photos"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className={`block w-full min-w-0 font-body text-base text-ink file:mr-3 file:h-11 file:rounded-full file:border file:border-solid file:border-[#85838A] file:bg-white file:px-5 file:font-subhead file:text-base file:font-semibold file:text-ink ${FOCUS_RING}`}
        />
      )}
    </Field>
  )
}

export { Field, fieldClass }
