'use client'

import { useState, useTransition } from 'react'
import { CircleAlert } from 'lucide-react'

import { Switch } from '@/components/signed-in/kit/Switch'

export type SaveResult = { error: string } | { success: true } | object

/**
 * Ticket 420 (Signed-In Refresh): a kit Switch that saves as soon as it is
 * flipped, and flips back with a message if the save fails. The same
 * behaviour as today's Receipt Emails, Privacy, Notifications and Inbox
 * switches; only the look moves onto the kit (rule 28: role="switch",
 * aria-checked, the whole row is the target).
 */
export function SavingSwitch({
  id,
  label,
  sub,
  initialOn,
  save,
  savedText = () => 'Saved.',
  testId,
}: {
  id: string
  label: string
  sub?: string
  initialOn: boolean
  save: (next: boolean) => Promise<SaveResult>
  savedText?: (on: boolean) => string
  testId?: string
}) {
  const [on, setOn] = useState(initialOn)
  const [message, setMessage] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  function flip(next: boolean) {
    setOn(next)
    setMessage(null)
    startTransition(async () => {
      const result = await save(next)
      if (result && 'error' in result) {
        setOn(!next)
        setMessage({ kind: 'error', text: result.error })
      } else {
        setMessage({ kind: 'saved', text: savedText(next) })
      }
    })
  }

  return (
    <div className="flex min-w-0 flex-col" data-saving-switch={id}>
      <Switch id={id} label={label} sub={sub} checked={on} onCheckedChange={flip} disabled={pending} testId={testId} />
      <div aria-live="polite" className="min-h-5 pl-14">
        {message?.kind === 'saved' && <p className="font-subhead text-sm text-charcoal">{message.text}</p>}
        {message?.kind === 'error' && (
          <p role="alert" className="flex items-start gap-1.5 font-subhead text-sm text-[#9E2A2A]">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {message.text}
          </p>
        )}
      </div>
    </div>
  )
}
