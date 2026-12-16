import type { ReactElement } from 'react'
import { render } from '@react-email/components'

import {
  BackInStockEmail,
  BusinessRepliedEmail,
  NewMatchEmail,
  NewPostEmail,
  ReorderEmail,
  backInStockSubject,
  businessRepliedSubject,
  newMatchSubject,
  newPostSubject,
  reorderSubject,
  type HabitFooter,
} from '@/lib/email/templates/habit-alerts'
import {
  OwnerWeeklyEmail,
  WEEKLY_EDIT_SUBJECT,
  WeeklyEditEmail,
  ownerWeeklySubject,
} from '@/lib/email/templates/habit-weekly'
import { PREF_COPY, type NotifyPref } from '@/lib/notify/kinds'

// Ticket 365: the habit emails with sample words, for the founder's GATE-COMMS
// copy OK before FEATURE_HABITS goes on. Nothing is sent here. The footer
// links are samples; the real ones carry a signed unsubscribe link.

const SITE = 'https://theblacqlist.com'

const footer = (pref: NotifyPref): HabitFooter => ({
  switchLabel: PREF_COPY[pref].label,
  unsubscribeUrl: `${SITE}/email/unsubscribe`,
  manageUrl: `${SITE}/account/notifications`,
  postalAddress: 'The postal address from SENDER_POSTAL_ADDRESS shows here',
})

export const HABIT_PREVIEWS: { key: string; subject: string; email: ReactElement }[] = [
  {
    key: 'reorder',
    subject: reorderSubject('Pantry'),
    email: (
      <ReorderEmail listName="Pantry" day={6} lines={7} buttonUrl={`${SITE}/account/lists`} footer={footer('reorder')} />
    ),
  },
  {
    key: 'back-in-stock',
    subject: backInStockSubject('Shea Butter Body Cream'),
    email: (
      <BackInStockEmail
        productName="Shea Butter Body Cream"
        shopName="Golden Hour Goods"
        listName="Self Care"
        buttonUrl={`${SITE}/marketplace/products/shea-butter-body-cream`}
        footer={footer('back_in_stock')}
      />
    ),
  },
  {
    key: 'new-match',
    subject: newMatchSubject('Pantry'),
    email: (
      <NewMatchEmail
        listName="Pantry"
        newNames={['Smoked Hot Sauce', 'Cast Iron Cornbread Mix', 'Sorrel Tea']}
        total={5}
        buttonUrl={`${SITE}/account/lists`}
        footer={footer('list_alerts')}
      />
    ),
  },
  {
    key: 'new-post',
    subject: newPostSubject('Sweet Auburn Bakery'),
    email: (
      <NewPostEmail
        businessName="Sweet Auburn Bakery"
        headline="Sweet Potato Pies Are Back This Weekend"
        postBody="Order by Friday noon for Saturday pickup."
        buttonUrl={`${SITE}/atlanta/business/sweet-auburn-bakery`}
        footer={footer('list_alerts')}
      />
    ),
  },
  {
    key: 'business-replied',
    subject: businessRepliedSubject('Sweet Auburn Bakery'),
    email: (
      <BusinessRepliedEmail
        businessName="Sweet Auburn Bakery"
        buttonUrl={`${SITE}/account/messages`}
        footer={footer('business_replied')}
      />
    ),
  },
  {
    key: 'weekly-edit',
    subject: WEEKLY_EDIT_SUBJECT,
    email: (
      <WeeklyEditEmail
        data={{
          newSince: [
            { listName: 'Pantry', count: 3 },
            { listName: 'Self Care', count: 1 },
          ],
          newSinceUrl: `${SITE}/account/lists`,
          weekend: [
            { name: 'Sweet Auburn Holiday Market', when: 'Sat, Dec 19, 10:00 AM', href: `${SITE}/atlanta-ga/event/holiday-market` },
            { name: 'Jazz on the Westside', when: 'Sun, Dec 20, 6:00 PM', href: `${SITE}/atlanta-ga/event/jazz-westside` },
          ],
          cityName: 'Atlanta',
          business: { name: 'Golden Hour Goods', href: `${SITE}/atlanta-ga/business/golden-hour-goods` },
          footprint: { amount: '$214', businesses: 5, url: `${SITE}/account/spending` },
          collective: { month: 'November', amount: '$3,480', receipts: 41, businesses: 17, url: `${SITE}/flow-map` },
        }}
        buttonUrl={SITE}
        footer={footer('weekly_edit')}
      />
    ),
  },
  {
    key: 'owner-weekly',
    subject: ownerWeeklySubject('Sweet Auburn Bakery'),
    email: (
      <OwnerWeeklyEmail
        data={{
          pageName: 'Sweet Auburn Bakery',
          stats: { views: 128, saves: 9 },
          waiting: [
            { label: 'Answer Messages', detail: '2 messages waiting for a reply.', href: `${SITE}/dashboard/messages` },
          ],
          oneThing: {
            label: 'Post an Update',
            detail: 'Share a special, an event or something new. It stays on your page for up to 30 days.',
            href: `${SITE}/dashboard/posts`,
          },
        }}
        buttonUrl={`${SITE}/dashboard`}
        footer={footer('owner_weekly')}
      />
    ),
  },
  {
    // Shop round 2, 2c: the same note for a page that sells.
    key: 'owner-weekly-shop',
    subject: ownerWeeklySubject('Sweet Auburn Bakery'),
    email: (
      <OwnerWeeklyEmail
        data={{
          pageName: 'Sweet Auburn Bakery',
          stats: { views: 128, saves: 9 },
          shop: {
            toShip: 2,
            firstShip: 'Ship by Tomorrow',
            sales: { orders: 5, total: '$142.50' },
            low: [
              { name: 'Sweet Potato Pie Spice', left: 2, href: `${SITE}/dashboard/products` },
              { name: 'Peach Cobbler Jam', left: 4, href: `${SITE}/dashboard/products` },
            ],
            moreLow: 0,
            soldOut: [{ name: 'Pound Cake Gift Tin', href: `${SITE}/dashboard/products` }],
            moreSoldOut: 0,
            ordersHref: `${SITE}/dashboard/orders`,
            lowHref: `${SITE}/dashboard/products?tab=low_stock`,
            soldOutHref: `${SITE}/dashboard/products?tab=sold_out`,
          },
          waiting: [],
          oneThing: {
            label: 'Post an Update',
            detail: 'Share a special, an event or something new. It stays on your page for up to 30 days.',
            href: `${SITE}/dashboard/posts`,
          },
        }}
        buttonUrl={`${SITE}/dashboard`}
        footer={footer('owner_weekly')}
      />
    ),
  },
]

export async function HabitEmailPreviews() {
  const rendered = await Promise.all(HABIT_PREVIEWS.map(async (p) => ({ ...p, html: await render(p.email) })))
  return (
    <section className="space-y-3" data-habit-email-previews="">
      <div>
        <h2 className="font-headline text-xl text-brand-black">Habit Emails</h2>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
          The reminders members turn on in Notifications: a reorder reminder, back in stock, new on a list and a new
          post from a saved business. Each needs your copy OK before FEATURE_HABITS goes on. Sample words, nothing is
          sent.
        </p>
      </div>
      {rendered.map((p) => (
        <details key={p.key} className="rounded-xl border border-charcoal/10 bg-white" data-habit-email={p.key}>
          <summary className="cursor-pointer px-4 py-3 font-subhead text-sm font-semibold text-brand-black">
            {p.subject}
          </summary>
          <iframe
            title={`${p.subject} Preview`}
            srcDoc={p.html}
            sandbox=""
            className="w-full h-[760px] border-0 bg-[#F5F5F0]"
          />
        </details>
      ))}
    </section>
  )
}
