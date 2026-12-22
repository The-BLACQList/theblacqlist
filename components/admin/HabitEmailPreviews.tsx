import type { ReactElement } from 'react'
import { render } from '@react-email/components'

import {
  BackInStockEmail,
  BusinessRepliedEmail,
  NewMatchEmail,
  NewPostEmail,
  DayPlanEmail,
  ReorderEmail,
  backInStockSubject,
  dayPlanSubject,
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
import { FOCUS_RING } from '@/components/account/refresh/look'
import { PANEL } from '@/components/admin/adminClasses'

// Tickets 365, 378 and 384: the habit emails with sample words, for the founder's GATE-COMMS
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
    key: 'day-plan',
    subject: dayPlanSubject('Sat, Dec 26', 'Morning Ritual Coffee', 3),
    email: (
      <DayPlanEmail
        day="Sat, Dec 26"
        items={[
          { type: 'stop', time: '10:00 AM', purpose: 'Coffee', name: 'Morning Ritual Coffee', where: '412 Auburn Ave', travel: null, hours: 'Open 7 AM to 3 PM' },
          {
            type: 'stop',
            time: '11:05 AM',
            purpose: 'A Class',
            name: 'Kiln & Clay Studio',
            where: '88 Foundry St',
            travel: 'Leave by 10:50 AM · About 15 min drive · 4.1 mi',
            hours: 'Open 10 AM to 4 PM',
          },
          { type: 'busy', time: '1:00 PM to 3:00 PM' },
          {
            type: 'stop',
            time: '3:30 PM',
            purpose: 'Shopping',
            name: 'Honeycomb Row Market',
            where: 'In Person · 15 Market Row',
            travel: 'Leave by 3:15 PM · About 15 min drive · 2.3 mi',
            hours: 'Hours Not Listed · Check Before You Go',
          },
        ]}
        planUrl={`${SITE}/account/plan?date=2026-12-26`}
        routes={[
          { label: 'Route Before Busy', url: 'https://www.google.com/maps/dir/?api=1' },
          { label: 'Route After Busy', url: 'https://www.google.com/maps/dir/?api=1' },
        ]}
        footer={footer('day_plan')}
      />
    ),
  },
  {
    key: 'weekly-edit',
    subject: WEEKLY_EDIT_SUBJECT,
    email: (
      <WeeklyEditEmail
        data={{
          cityName: 'Atlanta',
          weekLabel: 'Thu, Dec 17 to Sun, Dec 20',
          week: [
            {
              title: 'Sweet Auburn Holiday Market',
              note: 'This Week · Sat, Dec 19, 10:00 AM',
              href: `${SITE}/atlanta/event/holiday-market`,
            },
            {
              title: 'Sweet Potato Pies Are Back',
              note: 'Happening Now · Sweet Auburn Bakery',
              href: `${SITE}/atlanta/business/sweet-auburn-bakery`,
            },
          ],
          business: {
            title: 'Golden Hour Goods',
            note: 'Home Goods',
            href: `${SITE}/atlanta/business/golden-hour-goods`,
          },
          saved: [
            { title: 'Holiday Gift Sets', note: 'New Deal · Shea Studio', href: `${SITE}/atlanta/business/shea-studio` },
            {
              title: 'Jazz on the Westside',
              note: 'New Event · Westside Arts',
              href: `${SITE}/atlanta/event/jazz-westside`,
            },
          ],
          newSince: [
            { listName: 'Pantry', count: 3 },
            { listName: 'Self Care', count: 1 },
          ],
          newSinceUrl: `${SITE}/account/lists`,
        }}
        buttonUrl={`${SITE}/account`}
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
  const rendered = await Promise.all(
    HABIT_PREVIEWS.map(async (p) => ({ ...p, html: await render(p.email) }))
  )
  return (
    <section className="space-y-3" data-habit-email-previews="">
      <div>
        <h2 className="font-headline text-xl text-brand-black look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:text-ink">
          Habit Emails
        </h2>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5 look-new:text-base look-new:text-charcoal">
          The emails members turn on in Notifications: a reorder reminder, back in stock, new on a
          list, a new post from a business they saved, A Business Replied, the Thursday Weekly Edit
          and the owner weekly note. Each needs your copy OK before FEATURE_HABITS goes on. Sample
          words, nothing is sent.
        </p>
      </div>
      {rendered.map((p) => (
        <details
          key={p.key}
          className={`${PANEL} look-new:overflow-hidden`}
          data-habit-email={p.key}
        >
          <summary
            className={`cursor-pointer px-4 py-3 font-subhead text-sm font-semibold text-brand-black look-new:min-h-11 look-new:text-base look-new:text-ink ${FOCUS_RING}`}
          >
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
