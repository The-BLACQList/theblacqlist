'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { ToastRegion, type ToastMessage } from '@/components/signed-in/kit/Toast'
import { moveBackAction, type DecisionKind } from '@/lib/actions/admin/moveBack'

export interface Decision {
  kind: DecisionKind
  id: string
  /** The status it moved to, so Undo never reverses a later decision. */
  from: string
  place: string
  /** "Approved", then the place in bold, then `rest`. */
  verb: string
  rest: string
  /** "Undo Approval": the place follows it in the button's name. */
  undo: string
}

/** Where the focus goes once the list is on screen again. */
export interface FocusRequest {
  n: number
  at: number
  /** A row's key. Null means the first row. */
  row: string | null
}

interface DecisionToasts {
  decided: (d: Decision, nextRow: string | null) => void
  say: (message: ReactNode) => void
  focus: FocusRequest
  /** The request if nobody has answered it yet, and it is recent. */
  takeFocus: (r: FocusRequest) => FocusRequest | null
}

const Ctx = createContext<DecisionToasts | null>(null)

export function useDecisionToasts(): DecisionToasts {
  const value = useContext(Ctx)
  if (!value) throw new Error('useDecisionToasts needs DecisionToastProvider')
  return value
}

/**
 * Ticket 428, F4 and DR-007: the one Undo toast for Claims, Receipts and
 * Reviews. It sits in the admin layout, so it is on the page from load and
 * outlives the step from a claim back to the list.
 */
export function DecisionToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [focus, setFocus] = useState<FocusRequest>({ n: 0, at: 0, row: null })
  const answered = useRef(0)

  const takeFocus = useCallback((r: FocusRequest) => {
    if (r.n <= answered.current) return null
    answered.current = r.n
    // A list opened much later keeps its own focus.
    return Date.now() - r.at < 8000 ? r : null
  }, [])

  const say = useCallback((message: ReactNode) => {
    setToast({ id: crypto.randomUUID(), message })
  }, [])

  const decided = useCallback(
    (d: Decision, nextRow: string | null) => {
      const place = <b className="font-semibold">{d.place}</b>
      const undo = async () => {
        let line: ReactNode
        try {
          const result = await moveBackAction({ kind: d.kind, id: d.id, from: d.from })
          if ('error' in result) {
            line = result.error
          } else {
            line = (
              <>
                {place} is back in Pending.
                {result.emailed && ' An email about the first decision had already gone out.'}
              </>
            )
            setFocus((f) => ({ n: f.n + 1, at: Date.now(), row: d.id }))
          }
        } catch {
          line = "That didn't go through. Please try again."
        }
        say(line)
      }
      setToast({
        id: crypto.randomUUID(),
        message: (
          <>
            {d.verb} {place}
            {d.rest}
          </>
        ),
        undoName: `${d.undo}: ${d.place}`,
        onUndo: () => void undo(),
      })
      setFocus((f) => ({ n: f.n + 1, at: Date.now(), row: nextRow }))
    },
    [say]
  )

  const value = useMemo(
    () => ({ decided, say, focus, takeFocus }),
    [decided, say, focus, takeFocus]
  )
  const close = useCallback(() => setToast(null), [])

  return (
    <Ctx.Provider value={value}>
      {/* Room under the page, so the toast never sits on the last buttons. */}
      <div className={toast ? 'pb-28' : undefined}>{children}</div>
      <ToastRegion toast={toast} onClose={close} />
    </Ctx.Provider>
  )
}
