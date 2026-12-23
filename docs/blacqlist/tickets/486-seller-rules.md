# 486: The Shop follows three Seller Agreement rules it did not

**Founder, 23 Dec 2026 (relayed by Ops):** yes to build all three. The staging migration, the merge and go-live each wait for their own OK.

## What was wrong

The draft Seller Agreement promises three things the code did not do.

| Rule | Agreement | Before 486 |
|---|---|---|
| Strikes | 21.1: three in any 6 months pause selling | Strikes never expired |
| Open cases | 6.4: one open case holds that order's amount plus the dispute fee; two or more stop all payouts | Only the order with the case was held |
| New seller | First 90 days of selling or first 10 shipped orders, whichever ends later | Ended on approvals, not on time or orders |

## What changed

- **Strikes** are kept one row each and count for 6 months. A reversed decision removes them.
- **One open case or card dispute:** the order's amount plus the $15 dispute fee comes off the seller's other payouts. It is sent when the case closes, less any refunds the seller owes.
- **Two or more open:** no payouts to that seller until fewer than two are open.
- **If the job cannot tell what is open,** it pays nobody on that run.
- **New seller** follows the agreement. The 7 extra days are set when the order ships.
- **Seller order pages** show "Held Back for an Open Case" and what became of the money. **Admin orders** show the New Seller tag, the stopped payouts and the held amounts.
- **Strike email** gains one sentence: "Each strike drops off 6 months after it was given." (GATE-COMMS)

Migration: `20270120000000_seller_rules.sql`, with its undo steps in the header.

## Good to know

- A pause is not lifted when a strike expires. The founder lifts it.
- A case and a card dispute on the same order count as two.
- Cancel requests count as open cases.
- Strikes given before 486 count from the day the migration runs.
- `SHOP_PAYOUTS_PAUSED` also stops held money going out.
- The `shipped` event now records `new_seller` in place of `trust`.

## Not in this ticket

Automatic strikes for auto-canceled orders, the 12-month takedown count, and reserves (6.5).
