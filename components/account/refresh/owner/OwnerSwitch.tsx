import { FOCUS_RING, TARGET } from '@/components/account/refresh/look'
import type { OwnerBlock } from '@/lib/account/refresh/owner'
import { setOwnerBlockAction } from '@/lib/actions/account/ownerSwitches'

/** Ticket 412: Hide or Show one owner block (O1, O2) on /account. */
export function OwnerSwitch({
  block,
  hide,
  label,
  onDark = false,
}: {
  block: OwnerBlock
  hide: boolean
  label: string
  onDark?: boolean
}) {
  return (
    <form action={setOwnerBlockAction} data-testid={`owner-switch-${block}`}>
      <input type="hidden" name="block" value={block} />
      <input type="hidden" name="hide" value={hide ? '1' : '0'} />
      <button
        type="submit"
        className={`${TARGET} font-subhead text-sm font-semibold underline underline-offset-4 ${
          onDark ? 'text-white/90 hover:text-white' : 'text-charcoal hover:text-ink'
        } ${FOCUS_RING}`}
      >
        {label}
      </button>
    </form>
  )
}
