# 492: Private Documents Are Deleted on Time

**Founder, 24 Dec 2026:** delete ownership documents 12 months after a decision, and when the account is deleted. The Privacy Policy says both from Jan 19, 2027 (ticket 491; date moved by 501), so this ships first.

## What it does

- The daily clean-up deletes documents sent to claim or verify a business 12 months after we decide. One still waiting keeps its document.
- A new date, `listings.verification_reviewed_at`, records the decision, because a declined request has no date today.
- Deleting an account also deletes its documents, and clears the person's name, email, phone and notes from claims and booking requests. Today these stay behind.
- The delete screen stops calling totals "anonymous", and says to ask us first if you want your spend taken out.

Migration: `20270123000000`. Production had no documents and no bookings on 24 Dec 2026.
