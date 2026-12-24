import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'

/**
 * Ticket 417: a note on the page ("Your page is hidden until you add hours").
 * Status hues stay in the pills (rule 9), so a note is ink on the inset grey,
 * and only a problem the person must act on takes the Danger outline (N3).
 * Static by default; `alert` makes it announce, for a message that appears
 * after something the person did. `done` (478) says something worked, in the
 * Live pill's green, and is announced politely.
 */
export function Notice({
  title,
  children,
  action,
  tone = 'note',
  alert = false,
}: {
  title?: string
  children: ReactNode
  action?: ReactNode
  tone?: 'note' | 'problem' | 'done'
  alert?: boolean
}) {
  const problem = tone === 'problem'
  const done = tone === 'done'
  const Icon = problem ? CircleAlert : done ? CircleCheck : Info
  const accent = problem ? 'text-[#9E2A2A]' : done ? 'text-[#11633C]' : 'text-ink'
  return (
    <div
      role={alert ? 'alert' : done ? 'status' : undefined}
      data-kit="notice"
      data-tone={tone}
      className={`flex flex-wrap items-start gap-3 rounded-xl p-4 md:px-5 ${
        problem
          ? 'border-2 border-[#9E2A2A] bg-white'
          : done
            ? 'border border-[#11633C]/25 bg-[#E3F0E8]'
            : 'border border-[#E7E6EB] bg-[#ECEBEF]'
      }`}
    >
      <Icon className={`mt-0.5 size-5 shrink-0 ${accent}`} aria-hidden="true" />
      <div className="min-w-0 flex-[1_1_240px]">
        {title && <p className="font-subhead text-base font-semibold text-ink">{title}</p>}
        <div className="font-body text-base text-ink">{children}</div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-3">{action}</div>}
    </div>
  )
}
