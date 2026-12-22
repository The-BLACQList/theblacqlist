import { permanentRedirect } from 'next/navigation'

/** Ticket 414 (founder 12-20): Plan Your Saturday became Plan Your Day at /account/plan. */
export default function SaturdayMoved() {
  permanentRedirect('/account/plan')
}
