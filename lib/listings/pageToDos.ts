import { computePageChecklist, type ChecklistItem, type ChecklistResult } from '@/lib/ai/checklist'
import { CHAPTERS_MIN_PHOTOS } from '@/lib/entity-page/chapters-eligibility'
import { creatorChecklistFacts } from '@/lib/listings/creatorAttributes'
import { EDIT_TABS, TAB_SECTIONS, type EditTabId } from '@/lib/listings/editTabs'
import type { FinishData } from '@/lib/listings/finishData'
import { FINISH_ITEMS } from '@/lib/listings/finishItems'
import { placeAndButtons } from '@/lib/listings/meterFacts'
import { sectionForItem } from '@/lib/listings/sectionTiles'

// =============================================================================
// Founder 12-19: "the your page and to-dos should link to the relevant edit or
// area page. I don't want to have to guess what else is left to do as a page
// owner." Every open item on the plan-aware Page Strength list (the editor's
// own meter), each with a link to the card it is filled in. Pure and
// client-safe.
// =============================================================================

/** What to do, as a short ask. Done rows use the FINISH_ITEMS noun instead. */
const TODO_LABELS: Record<string, string> = {
  tagline: 'Write a One-Line Tagline',
  description: 'Write Your About, 100+ Characters',
  logo: 'Add a Logo or Profile Photo',
  cover: 'Add a Cover Photo',
  gallery: `Add ${CHAPTERS_MIN_PHOTOS} Gallery Photos`,
  cta: 'Choose Your Main Button',
  extra_button: 'Add a Second Button',
  contact: 'Add a Phone or Website',
  hours: 'Set Your Hours',
  where: 'Put Your Address on the Map',
  service_area: 'Say the Area You Serve',
  founded_year: 'Add the Year You Started',
  price_range: 'Pick a Price Range',
  social: 'Add a Social Link',
  service: 'List a Service',
  meta_title: 'Write a Search Title',
  meta_description: 'Write a Search Description',
  niche: 'Pick a Niche',
  sample: 'Add a Sample Post or Video',
}

export interface PageToDo {
  id: string
  /** "Add a Cover Photo" while open; "Cover Photo" once done. */
  label: string
  done: boolean
  weight: number
  /** The edit tab it lives in, e.g. "Photos & Video". */
  area: string
  /** The edit page, opened on that tab with the card in view. */
  href: string
}

export interface PageToDos {
  open: PageToDo[]
  done: PageToDo[]
  doneCount: number
  total: number
  /** The edit page itself, for "Edit Page" once everything is done. */
  editHref: string
}

const TAB_LABEL = new Map<EditTabId, string>(EDIT_TABS.map((t) => [t.id, t.label]))

export function editHref(pageId: string, anchor = ''): string {
  return `/dashboard/pages/${pageId}/edit${anchor}`
}

function toDo(item: ChecklistItem, pageId: string): PageToDo {
  const finish = FINISH_ITEMS[item.id]
  const tab = sectionForItem(item.id)
  // An item with no card of its own still links: to its tab's first card,
  // else the edit page. Never plain text.
  const anchor = finish?.anchor ?? (tab ? `#${TAB_SECTIONS[tab][0]}` : '')
  return {
    id: item.id,
    label: item.passed ? (finish?.label ?? item.label) : (TODO_LABELS[item.id] ?? finish?.label ?? item.label),
    done: item.passed,
    weight: item.weight,
    area: (tab && TAB_LABEL.get(tab)) || 'Edit Page',
    href: editHref(pageId, anchor),
  }
}

/** Open items first, biggest win first; done items keep the meter's order. */
export function pageToDos(items: readonly ChecklistItem[], pageId: string): PageToDos {
  const all = items.map((i) => toDo(i, pageId))
  const open = all.filter((t) => !t.done).sort((a, b) => b.weight - a.weight)
  const done = all.filter((t) => t.done)
  return { open, done, doneCount: done.length, total: all.length, editHref: editHref(pageId) }
}

/**
 * The editor's Page Strength checklist for a loaded page: the same arguments
 * PageFinishView and the owner Cue pass, so all three lists agree. Items the
 * plan can't reach are left out.
 */
export function checklistForPage(data: FinishData, locationCardShown: boolean): ChecklistResult {
  return computePageChecklist(
    {
      tagline: data.tagline,
      meta_title: data.metaTitle,
      meta_description: data.metaDescription,
      cover_image_path: data.coverImagePath,
      logo_path: data.logoPath,
      entity_type: data.entityType,
    },
    data.details,
    data.media.length,
    data.services.length,
    data.hoursCount,
    data.tier ?? undefined,
    data.entityType === 'creator' ? creatorChecklistFacts(data) : null,
    placeAndButtons(data, locationCardShown)
  )
}
