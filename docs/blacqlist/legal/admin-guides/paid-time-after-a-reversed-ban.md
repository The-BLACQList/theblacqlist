# Making Up Paid Time After a Reversed Ban

For: admins. A ban cancels the paid plan in Stripe straight away. Lifting it gives back sign-in, but **not the plan**. Section 13.9 of the Terms says we make up the time they lost. This is done by hand.

## Steps

1. **Lift the ban:** Admin → Users → the account. Put Back each page that was hidden.
2. **Find the plan:** in Stripe, open the customer and the cancelled subscription. Note the price paid, the start and end of that term, and the day of the ban.
3. **Work out what they lost:** price paid ÷ days in the term × days from the ban to the end of the term.
   - Example: $120 for a year, banned with 200 days left. $120 ÷ 365 × 200 = **$65.75**.
4. **Ask which they'd like:**
   - **Credit:** add it to the customer's balance in Stripe. It comes off their next payment when they pick a plan again.
   - **Extra time:** have an engineer start the plan again with the lost days free.
   - **Refund:** refund that amount on the original payment.
5. **Email them** what you did and the amount.
6. **Write it down:** add a note on the Stripe customer with the date, the amount, and "ban reversed".

Do it within 5 business days of lifting the ban. If you lifted a **restriction**, do nothing: the plan was never cancelled.
