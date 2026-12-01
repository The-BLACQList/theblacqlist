// Ticket 303. Account standing pill for the admin users pages.

export function StandingBadge({ status }: { status: 'restricted' | 'banned' | null }) {
  if (status === 'banned')
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold font-subhead bg-red-50 text-red-700 border-red-200">
        Banned
      </span>
    )
  if (status === 'restricted')
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold font-subhead bg-amber-50 text-amber-700 border-amber-200">
        Restricted
      </span>
    )
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold font-subhead bg-green-50 text-green-700 border-green-200">
      Good Standing
    </span>
  )
}
