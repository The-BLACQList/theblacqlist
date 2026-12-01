// Ticket 302. THE BLACQLIST is applied for (USPTO serial 50245390, filed
// 2026-12-01, owner BLACQList, LLC), not registered, so it carries ™, never the registered symbol.
// It goes on the wordmark and the first prominent mention on a key page, not on
// every mention.

/** The ™ after the brand name, small and raised. */
export function Trademark({ className = '' }: { className?: string }) {
  return (
    <sup className={`ml-[0.1em] align-super text-[0.5em] font-normal tracking-normal ${className}`}>
      ™
    </sup>
  )
}

/** The footer's trademark notice. */
export const TRADEMARK_NOTICE = 'THE BLACQLIST is a trademark of BLACQList, LLC.'
