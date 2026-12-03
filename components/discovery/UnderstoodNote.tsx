import { understoodNoteText, type Understood } from '@/lib/search/rescue'

/**
 * The line above the grid when a rescue filled it (tickets 254 and 317): the
 * cards should never look like matches for words they do not contain. Same
 * line on /search, /discover and /discover/[citySlug].
 */
export function UnderstoodNote({ understood }: { understood?: Understood }) {
  if (!understood) return null
  return (
    <p className="font-subhead text-sm text-charcoal mb-4" data-testid="search-understood">
      {understoodNoteText(understood)}
    </p>
  )
}
