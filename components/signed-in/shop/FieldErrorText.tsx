import { CircleAlert } from 'lucide-react'

import { cn } from '@/lib/utils'
import { N_ERROR } from './look'

/**
 * One field's error in the Shop's product editor (rule 30): an icon and
 * 14px words in the error colour.
 */
export function FieldErrorText({
  id,
  text,
  className,
}: {
  id?: string
  text?: string
  className?: string
}) {
  if (!text) return null
  return (
    <p
      id={id}
      role="alert"
      className={cn(
        'flex items-start gap-1.5',
        N_ERROR,
        className
      )}
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0 block" aria-hidden="true" />
      {text}
    </p>
  )
}
