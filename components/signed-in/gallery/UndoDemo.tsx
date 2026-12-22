'use client'

import { useRef, useState } from 'react'

import { actionName, FOCUS_RING } from '@/components/account/refresh/look'
import { ListRow, ListRows } from '@/components/signed-in/kit/ListRow'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { ToastRegion, type ToastMessage } from '@/components/signed-in/kit/Toast'

type Status = 'pending' | 'approved' | 'rejected'
interface Row {
  id: string
  name: string
  amount: string
  status: Status
}

const START: Row[] = [
  { id: 'r1', name: 'Rock Steady Atlanta', amount: '$61.20', status: 'pending' },
  { id: 'r2', name: 'Brown Sugar Babe', amount: '$18.75', status: 'pending' },
  { id: 'r3', name: 'Kiln & Clay Studio', amount: '$42.00', status: 'approved' },
]

const btn = `inline-flex min-h-11 items-center rounded-full px-4 font-subhead text-base font-semibold ${FOCUS_RING}`

/**
 * Ticket 417, DR-007 as the founder confirmed it: Approve or Reject moves the
 * row at once, the toast offers Undo for 10 seconds (paused on hover and
 * focus), and a decided row always offers Move Back to Pending. Sample rows
 * only; nothing is saved.
 */
export function UndoDemo() {
  const [rows, setRows] = useState(START)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const shown = useRef(0)

  const set = (id: string, status: Status) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)))

  const decide = (r: Row, status: 'approved' | 'rejected') => {
    set(r.id, status)
    const word = status === 'approved' ? 'Approved' : 'Rejected'
    shown.current += 1
    setToast({
      id: `${r.id}-${shown.current}`,
      message: `${word} ${r.name}, ${r.amount}. It moved to ${word}.`,
      undoName: actionName(status === 'approved' ? 'Undo Approval' : 'Undo Rejection', r.name),
      onUndo: () => set(r.id, 'pending'),
    })
  }

  return (
    <div className="grid gap-3" data-testid="undo-demo">
      <ListRows label="Sample Receipts">
        {rows.map((r) => (
          <ListRow
            key={r.id}
            title={r.name}
            sub={r.amount}
            badge={<StatusPill status={r.status} />}
            actions={
              r.status === 'pending' ? (
                <>
                  <button
                    type="button"
                    aria-label={actionName('Approve', r.name)}
                    onClick={() => decide(r, 'approved')}
                    className={`${btn} bg-ink text-white`}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    aria-label={actionName('Reject', r.name)}
                    onClick={() => decide(r, 'rejected')}
                    className={`${btn} border border-[#85838A] bg-white text-ink`}
                  >
                    Reject
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label={actionName('Move Back to Pending', r.name)}
                  onClick={() => set(r.id, 'pending')}
                  className={`inline-flex min-h-11 items-center font-subhead text-base font-semibold text-amber underline underline-offset-4 ${FOCUS_RING}`}
                >
                  Move Back to Pending
                </button>
              )
            }
          />
        ))}
      </ListRows>
      <ToastRegion toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
