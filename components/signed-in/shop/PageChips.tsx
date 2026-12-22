import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'

/**
 * Ticket 430: which business page a Shop tool is showing, for an owner with
 * more than one. Links, so the current one says aria-current="page".
 */
export function PageChips({
  pages,
  currentId,
  hrefFor,
  testId,
}: {
  pages: { id: string; name: string }[]
  currentId: string
  hrefFor: (id: string) => string
  testId?: string
}) {
  if (pages.length < 2) return null
  return (
    <div data-testid={testId} className="[&_a]:whitespace-normal! [&_a]:[overflow-wrap:anywhere]">
      <FilterTabs
        label="Choose a Page"
        tabs={pages.map((p) => ({ label: p.name, href: hrefFor(p.id) }))}
        current={hrefFor(currentId)}
        keepEmpty
      />
    </div>
  )
}
