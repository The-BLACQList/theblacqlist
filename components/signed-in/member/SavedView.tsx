import Link from 'next/link'
import { ExternalLink } from 'lucide-react'

import { FOCUS_RING, actionName } from '@/components/account/refresh/look'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'
import { SaveButton } from '@/components/entity-page/SaveButton'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { ListRows } from '@/components/signed-in/kit/ListRow'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { Tag } from '@/components/signed-in/kit/Tag'
import { DeleteListButton, NewListButton, RenameListButton, type RailList } from '@/app/account/saved/ListRail'
import { ListPicker, type PickerList } from '@/app/account/saved/ListPicker'
import { SavedLoadError } from '@/app/account/saved/SavedLoadError'

import { BTN_PRIMARY, PAGE, TEXT_LINK } from './look'
import { ThinNote } from './ThinNote'

export interface SavedPlace {
  saveId: string
  listingId: string
  name: string
  href: string
  tagline: string | null
  city: string | null
  websiteUrl: string | null
  /** The lists this place is filed in, by id. */
  memberOf: string[]
}

const BASE = '/account/saved'
const SUB = 'Places you saved, and the lists you sorted them into.'

function Header({ withAction }: { withAction: boolean }) {
  return (
    <PageHeader
      eyebrow="My Account"
      title="Saved Places"
      sub={SUB}
      actions={
        withAction ? (
          <Link href="/discover" className={BTN_PRIMARY}>
            Find Places to Save
          </Link>
        ) : undefined
      }
    />
  )
}

/** Ticket 419: the load failure, in the new page frame. */
export function SavedErrorView() {
  return (
    <div className={PAGE} data-testid="saved-view">
      <Header withAction={false} />
      <SavedLoadError />
    </div>
  )
}

/**
 * Ticket 419: Saved Places on the List template (board v3 list|filled, thin,
 * empty). Shown only while FEATURE_SIGNED_IN_REFRESH is on; the page keeps
 * today's markup otherwise.
 *
 * The lists are the filter chips (URL-driven, ?list=<id>). A list the member
 * made stays as a chip even when it is empty, with no count (rule 34): hiding
 * it would leave no way to rename or delete it. New List, Rename and Delete
 * are the same dialogs the rail uses today.
 */
export function SavedView({
  places,
  total,
  lists,
  activeList,
  pickerLists,
  interests,
  offerEdit,
}: {
  /** The places in the current view (all, or the chosen list). */
  places: SavedPlace[]
  /** Every saved place, for the All count and the empty and thin states. */
  total: number
  lists: RailList[]
  activeList: RailList | null
  pickerLists: PickerList[]
  interests: { slug: string; label: string }[]
  offerEdit: boolean
}) {
  if (total === 0) {
    return (
      <div className={PAGE} data-testid="saved-view">
        <Header withAction={false} />
        <EmptyState
          title="No Saved Places Yet"
          body="Tap Save on any place on The BLACQList to keep it here for later."
          actions={
            <>
              <Link href="/discover" className={BTN_PRIMARY}>
                Find Places to Save
              </Link>
              <Link href="/account/recommended" className={TEXT_LINK}>
                See Places Picked for You
              </Link>
            </>
          }
        />
        {interests.length > 0 && (
          <section aria-labelledby="saved-interests" className="flex flex-col gap-3">
            <h2 id="saved-interests" className="font-headline text-[20px] font-medium leading-[1.25] text-ink">
              Start with What You Picked
            </h2>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {interests.map((i) => (
                <li key={i.slug}>
                  <Link
                    href={`/discover?category=${i.slug}`}
                    className={`inline-flex min-h-11 items-center rounded-full border border-[#85838A] bg-white px-4 font-subhead text-base font-medium text-ink hover:border-ink ${FOCUS_RING}`}
                  >
                    {i.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {offerEdit && <WeeklyEditCard className="max-w-lg" />}
      </div>
    )
  }

  const nameByList = new Map(lists.map((l) => [l.id, l.name]))
  const current = activeList ? `${BASE}?list=${activeList.id}` : BASE

  return (
    <div className={PAGE} data-testid="saved-view">
      <Header withAction />
      <div className="flex flex-col gap-3">
        <FilterTabs
          label="Saved Lists"
          all={{ label: 'All Saved', href: BASE, count: total }}
          tabs={lists.map((l) => ({
            label: l.name,
            href: `${BASE}?list=${l.id}`,
            count: l.count > 0 ? l.count : undefined,
          }))}
          current={current}
        />
        <div className="flex flex-wrap items-center gap-2" data-testid="saved-list-actions">
          <NewListButton />
          {activeList && (
            <>
              <RenameListButton list={activeList} />
              <DeleteListButton list={activeList} />
            </>
          )}
        </div>
      </div>

      {places.length === 0 ? (
        <EmptyState
          compact
          title={`Nothing in ${activeList?.name ?? 'This List'} Yet`}
          body="Go to All Saved and tap the list button beside a place to add it here."
          actions={
            <Link href={BASE} className={TEXT_LINK}>
              See All Saved
            </Link>
          }
        />
      ) : (
        <ListRows label="Your Saved Places">
          {places.map((p) => (
            <SavedRow key={p.saveId} p={p} nameByList={nameByList} pickerLists={pickerLists} />
          ))}
        </ListRows>
      )}

      {!activeList && total === 1 && (
        <ThinNote text="One place saved so far." href="/discover" label="Find Another Place" />
      )}
    </div>
  )
}

/**
 * One saved place. Type-led (DR-002): no photo, so the name leads. The name
 * is the link to the place; the row's own controls sit beside it, never inside
 * the link. The lists it is filed in are facts, so they are tags (rule 36).
 */
function SavedRow({
  p,
  nameByList,
  pickerLists,
}: {
  p: SavedPlace
  nameByList: Map<string, string>
  pickerLists: PickerList[]
}) {
  const filed = p.memberOf.flatMap((id) => {
    const name = nameByList.get(id)
    return name ? [{ id, name }] : []
  })
  return (
    <li data-kit="list-row" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5">
      <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
        <Link
          href={p.href}
          className={`inline-flex min-h-11 items-center self-start break-words font-subhead text-base font-semibold text-ink underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          {p.name}
        </Link>
        {p.tagline && <p className="line-clamp-2 font-body text-base text-ink">{p.tagline}</p>}
        {p.city && <p className="font-subhead text-sm text-charcoal">{p.city}</p>}
        {filed.length > 0 && (
          <ul className="m-0 mt-1 flex list-none flex-wrap gap-2 p-0" aria-label={`Lists for ${p.name}`}>
            {filed.map((f) => (
              <li key={f.id}>
                <Tag>{f.name}</Tag>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {p.websiteUrl && (
          <a
            href={p.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={actionName('Visit Website', p.name)}
            className={`inline-flex size-11 items-center justify-center rounded-full text-charcoal hover:bg-[#ECEBEF] hover:text-ink ${FOCUS_RING}`}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        )}
        <ListPicker listingId={p.listingId} listingName={p.name} lists={pickerLists} memberOf={p.memberOf} />
        <SaveButton listingId={p.listingId} initialSaved={true} refreshOnToggle surface="kit" className="size-11" />
      </div>
    </li>
  )
}
