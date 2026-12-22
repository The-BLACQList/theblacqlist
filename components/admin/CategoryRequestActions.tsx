'use client'

import { useActionState, useId } from 'react'

import { actionName } from '@/components/account/refresh/look'
import {
  NEW_APPROVE,
  NEW_ERROR,
  NEW_FIELD,
  NEW_LABEL,
  NEW_SECONDARY,
} from '@/components/admin/refresh/buttons'
import { reviewCategoryRequestAction } from '@/lib/actions/admin/reviewCategoryRequest'

const inputClass = `min-w-0 rounded-md border border-charcoal/15 bg-white px-2 py-1.5 font-body text-xs text-charcoal focus:border-amber-gold focus:outline-none focus:ring-1 focus:ring-amber-gold/40 look-new:max-sm:basis-full ${NEW_FIELD}`
const rowClass = 'flex items-center gap-2 look-new:gap-3 look-new:max-sm:flex-wrap'

export interface CategoryOption {
  id: string
  name: string
  /** Top-level group id; null when the option is itself a group. */
  groupId: string | null
}

interface Props {
  requestId: string
  proposedName: string
  /** The category the page sits in now, preselected in "Move to" when it is a subcategory. */
  currentCategoryId: string | null
  categories: CategoryOption[]
}

// The action row on /admin/category-requests. One form per decision, the same
// shape as ProblemReportActions. Every decision emails the owner, and every one
// leaves the page on a subcategory: Add makes one, Move and Decline pick one.
export function CategoryRequestActions({
  requestId,
  proposedName,
  currentCategoryId,
  categories,
}: Props) {
  const [addState, addDispatch, addPending] = useActionState(reviewCategoryRequestAction, null)
  const [moveState, moveDispatch, movePending] = useActionState(reviewCategoryRequestAction, null)
  const [declineState, declineDispatch, declinePending] = useActionState(
    reviewCategoryRequestAction,
    null
  )
  const nameId = useId()
  const moveId = useId()
  const declineId = useId()

  const isPending = addPending || movePending || declinePending
  const error =
    (addState as { error?: string } | null)?.error ??
    (moveState as { error?: string } | null)?.error ??
    (declineState as { error?: string } | null)?.error

  // Groups first, each followed by its subcategories.
  const groups = categories.filter((c) => c.groupId === null)
  const byGroup = new Map<string, CategoryOption[]>()
  for (const c of categories) {
    if (c.groupId === null) continue
    const list = byGroup.get(c.groupId) ?? []
    list.push(c)
    byGroup.set(c.groupId, list)
  }

  // The page usually waits on a group; only a subcategory is preselected.
  const currentIsSubcategory = categories.some(
    (c) => c.id === currentCategoryId && c.groupId !== null
  )
  const preselect = currentIsSubcategory ? (currentCategoryId ?? '') : ''

  return (
    <div className="flex w-full flex-col gap-3 sm:w-72 look-new:gap-5 look-new:sm:w-full look-new:sm:max-w-2xl">
      {error && (
        <p role="alert" className={`font-body text-xs text-red-600 ${NEW_ERROR}`}>
          {error}
        </p>
      )}

      <form action={addDispatch} className="flex flex-col gap-1.5">
        <input type="hidden" name="request_id" value={requestId} />
        <input type="hidden" name="decision" value="add" />
        <label
          htmlFor={nameId}
          className={`font-subhead text-xs font-semibold text-charcoal-soft ${NEW_LABEL}`}
        >
          Add as a New Category
        </label>
        <div className={rowClass}>
          <input
            id={nameId}
            name="name"
            type="text"
            defaultValue={proposedName}
            minLength={2}
            maxLength={60}
            required
            className={`flex-1 ${inputClass}`}
          />
          <button
            type="submit"
            disabled={isPending}
            aria-label={actionName('Add', proposedName)}
            className={`shrink-0 font-subhead text-xs font-semibold text-green-700 hover:text-green-900 disabled:opacity-50 ${NEW_APPROVE}`}
          >
            Add
          </button>
        </div>
      </form>

      <form action={moveDispatch} className="flex flex-col gap-1.5">
        <input type="hidden" name="request_id" value={requestId} />
        <input type="hidden" name="decision" value="move" />
        <label
          htmlFor={moveId}
          className={`font-subhead text-xs font-semibold text-charcoal-soft ${NEW_LABEL}`}
        >
          Or Move to One We Have
        </label>
        <div className={rowClass}>
          <SubcategorySelect
            id={moveId}
            defaultValue={preselect}
            groups={groups}
            byGroup={byGroup}
          />
          <button
            type="submit"
            disabled={isPending}
            aria-label={actionName('Move', proposedName)}
            className={`shrink-0 font-subhead text-xs font-semibold text-amber hover:text-brand-black disabled:opacity-50 ${NEW_SECONDARY}`}
          >
            Move
          </button>
        </div>
      </form>

      {/* Decline still files the page on a subcategory, never on the group (ticket 314). */}
      <form action={declineDispatch} className="flex flex-col gap-1.5">
        <input type="hidden" name="request_id" value={requestId} />
        <input type="hidden" name="decision" value="decline" />
        <label
          htmlFor={declineId}
          className={`font-subhead text-xs font-semibold text-charcoal-soft ${NEW_LABEL}`}
        >
          Or Decline and Move It To
        </label>
        <div className={rowClass}>
          <SubcategorySelect
            id={declineId}
            defaultValue={preselect}
            groups={groups}
            byGroup={byGroup}
          />
          <button
            type="submit"
            disabled={isPending}
            aria-label={actionName('Decline and Move', proposedName)}
            className={`shrink-0 font-subhead text-xs font-semibold text-charcoal-soft hover:text-charcoal disabled:opacity-50 ${NEW_SECONDARY}`}
          >
            Decline and Move
          </button>
        </div>
      </form>
    </div>
  )
}

/** The subcategory picker that "Move" and "Decline and Move" share. Groups are headings only. */
function SubcategorySelect({
  id,
  defaultValue,
  groups,
  byGroup,
}: {
  id: string
  defaultValue: string
  groups: CategoryOption[]
  byGroup: Map<string, CategoryOption[]>
}) {
  return (
    <select
      id={id}
      name="category_id"
      defaultValue={defaultValue}
      required
      className={`flex-1 ${inputClass}`}
    >
      <option value="" disabled>
        Pick a category
      </option>
      {/* Subcategories only: a page is never filed on a whole group (ticket 314). */}
      {groups
        .filter((g) => (byGroup.get(g.id) ?? []).length > 0)
        .map((g) => (
          <optgroup key={g.id} label={g.name}>
            {(byGroup.get(g.id) ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        ))}
    </select>
  )
}
