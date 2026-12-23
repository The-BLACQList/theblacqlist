import { CheckCircle2, EyeOff } from 'lucide-react'

interface CreatedBannerProps {
  /** The `?created=` value carried over from the create form. */
  status?: string
  kind: 'product' | 'service'
}

/**
 * Confirms what just happened after a create, and — when the owner chose Draft —
 * says plainly that it is not public and how to publish it. Without this, a draft
 * looks identical to a broken save: the row is in the dashboard and nowhere else.
 *
 * Any value other than 'active' or 'draft' renders nothing, so a stale or
 * hand-typed query string cannot put a false confirmation on the page.
 */
export function CreatedBanner({ status, kind }: CreatedBannerProps) {
  if (status !== 'active' && status !== 'draft') return null

  const noun = kind === 'product' ? 'Product' : 'Service'

  if (status === 'active') {
    return (
      <div
        role="status"
        className="flex items-start border gap-3 rounded-xl border-[#E7E6EB] bg-[#ECEBEF] p-4"
      >
        <CheckCircle2 className="mt-0.5 shrink-0 size-5 text-ink" aria-hidden="true" />
        <p className="font-body text-base text-ink">
          <span className="font-semibold">{noun} published.</span> It is live on your storefront and
          in the marketplace now.
        </p>
      </div>
    )
  }

  return (
    <div
      role="status"
      className="flex items-start border gap-3 rounded-xl border-[#E7E6EB] bg-[#ECEBEF] p-4"
    >
      <EyeOff className="mt-0.5 shrink-0 size-5 text-ink" aria-hidden="true" />
      <p className="font-body text-base text-ink">
        <span className="font-semibold">{noun} saved as a draft.</span> It is not publicly visible
        yet. Open it below and set Status to Active to publish it.
      </p>
    </div>
  )
}
