import { startTransition, type FormEvent } from 'react'

/**
 * Ticket 425: submit a form to an action without losing what was picked.
 *
 * React resets a form after `<form action={fn}>` runs. Controlled text boxes
 * come back, but selects and radios fall back to what they first showed, so a
 * refused save quietly turned Draft into Active. Sending the same FormData from
 * onSubmit skips that reset. For forms that hold their values in state.
 */
export function submitKeeping(action: (formData: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    startTransition(() => action(data))
  }
}
