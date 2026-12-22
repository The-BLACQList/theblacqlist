import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, type StatusKind } from '@/components/signed-in/kit/StatusPill'

/** The Shop's product stages, in the kit's four kinds of pill. */
export const STAGE_KIND: Record<string, StatusKind> = {
  live: 'done',
  in_review: 'waiting',
  not_approved: 'no',
  hidden: 'no',
}

/**
 * Ticket 430: the header of the Shop's add and edit product pages. Editing,
 * the page is named for the product, with its stage in words beside it.
 */
export function ProductPageHeader({
  title,
  on,
  stage,
  stageLabel,
}: {
  title: string
  /** The page that sells it, when editing. */
  on?: string
  stage?: string
  stageLabel?: string
}) {
  return (
    <PageHeader
      eyebrow="My Business"
      title={title}
      sub={`${on ? `Sold by ${on}. ` : 'Your draft saves on its own once it has a name. '}Every field is needed unless it says Optional.`}
      back={{ href: '/dashboard/products', label: 'Products' }}
      actions={
        stage && stageLabel ? (
          <span data-product-stage={stage}>
            <StatusPill status={stage} kind={STAGE_KIND[stage] ?? 'plain'} label={stageLabel} />
          </span>
        ) : undefined
      }
    />
  )
}
