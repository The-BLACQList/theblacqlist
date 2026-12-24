/**
 * Seed the editorial launch set — 3 articles + 2 guides written in the founder's
 * voice (decision-log, GATE-PUBLISH 2026-08-23).
 *
 * Lights up both homepage editorial surfaces in one run:
 *   - components/home/BlacqlightFeature.tsx  needs >= 1 published article
 *   - components/home/EditorialRail.tsx:49   needs >= 3 published articles + guides
 * This set publishes 3 articles + 2 guides, so the rail lands 4 cards against a
 * minimum of 3 and a single later unpublish does not drop it back under the guard.
 *
 * Usage:
 *   SUPABASE_URL=https://xxx.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=... \
 *   npx tsx scripts/seed-editorial-launch.ts [--dry-run] [--yes]
 *
 *   --dry-run   print the plan and write nothing (DRY_RUN=1 also works)
 *   --yes       confirm a remote target; required for staging or production
 *
 * Idempotent: articles and guides upsert on `slug`; guide sections are replaced
 * for their guide on each run. Re-running restores the intended state rather
 * than duplicating it.
 *
 * TARGET SAFETY: there is no dotenv and no --env flag here, matching
 * seed-launch-listings.ts. The database is chosen entirely by the exported
 * SUPABASE_URL, so a mistyped host silently writes to the wrong project. The
 * script prints the resolved project ref before writing and requires --yes for
 * any non-local host.
 *
 * The homepage hero is the article with the newest `published_at`
 * (app/page.tsx:98 orders published_at DESC, :185 takes row 0). Publishing by
 * hand makes that depend on the order of clicks. Here it is data: each article
 * carries an explicit `publishedOffsetMinutes` and the founder's piece is last,
 * so the hero is deterministic no matter what order this script writes in.
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env['SUPABASE_URL']
const SUPABASE_SERVICE_ROLE_KEY = process.env['SUPABASE_SERVICE_ROLE_KEY']
const DRY_RUN = process.env['DRY_RUN'] === '1' || process.argv.includes('--dry-run')

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.')
  console.error('Values are in .env.production.local / .env.staging.local (never commit them).')
  process.exit(1)
}

/**
 * Confirm the operator meant this database.
 *
 * Mirrors assertTargetConfirmed() in seed-launch-listings.ts. Local hosts run
 * unattended. Anything else is a consequential write behind GATE-DATA, so it
 * must be named out loud with --yes. The project ref is printed either way; it
 * is the only signal that distinguishes staging from production at the command
 * line. A dry run prints the target but never needs confirming, since it writes
 * nothing.
 */
function assertTargetConfirmed(url: string): void {
  const host = new URL(url).hostname
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')
  const ref = host.endsWith('.supabase.co') ? host.split('.')[0] : host

  console.log(`Target: ${isLocal ? 'LOCAL' : 'REMOTE'} — project ref "${ref}" (${host})`)
  if (DRY_RUN) {
    console.log('Mode:   DRY RUN — nothing will be written.\n')
    return
  }
  console.log('Mode:   LIVE — this run publishes to the project above.\n')

  if (isLocal || process.argv.includes('--yes')) return

  console.error(
    `Refusing to publish to remote project "${ref}" without confirmation.\n` +
      `Check the ref above against the project you intend to write to, then re-run with --yes.\n` +
      `Publishing to a remote project is a GATE-PUBLISH and GATE-DATA action; confirm the gate before passing it.`
  )
  process.exit(1)
}

assertTargetConfirmed(SUPABASE_URL)

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

interface ArticleSeed {
  title: string
  slug: string
  subtitle: string
  authorName: string
  metaDescription: string
  tags: string[]
  /** Minutes before the run timestamp. Larger = older = further from the hero. */
  publishedOffsetMinutes: number
  body: string
}

interface GuideSectionSeed {
  heading: string
  body: string
}

interface GuideSeed {
  title: string
  slug: string
  subtitle: string
  /** Shown above the sections. Null when the subtitle already opens the guide. */
  description: string | null
  metaDescription: string
  city: string | null
  publishedOffsetMinutes: number
  /** A file in public/images/editorial. Left out = the cover set in admin stays. */
  coverImagePath?: string
  sections: GuideSectionSeed[]
}

// ---------------------------------------------------------------------------
// Articles. Ordered oldest to newest; the last one becomes the homepage hero.
// ---------------------------------------------------------------------------

const ARTICLES: ArticleSeed[] = [
  {
    title: 'A Page, Not a Listing',
    slug: 'a-page-not-a-listing',
    subtitle: 'The difference between being in a directory and being represented.',
    authorName: 'The BLACQList Team',
    metaDescription:
      'A listing is a row of data. A Page is a business introduced the way its owner would introduce it. Here is why The BLACQList builds Pages.',
    tags: ['pages', 'owners'],
    publishedOffsetMinutes: 20,
    body: `Ask any owner what happened after they got listed somewhere and you will hear a version of the same story. The name is spelled right. The hours are three years old. The one photo is the sign out front, shot from a car window.

Owners deserve better than that. So we built The BLACQList around the Page.

## A listing describes. A Page introduces.

A listing is a row of data. Name, address, phone, a star average. It answers exactly one question, which is whether the business exists.

A Page answers the questions people actually have before they spend money. What do you make. Who is behind the counter. What does the room feel like on a Saturday afternoon. Are you open right now. How do I buy something from you today.

Same business. A completely different amount of respect.

## The owner writes it

This is the part that changes everything, and it is the easiest part to skim past.

On most platforms, your business is described by whoever scraped it. Here, once you claim your Page, you write it. You set the hours, you add the photos, and you say what you are known for.

We do not think of that as a feature. We think of it as the entire point. Nobody describes your business better than you do, and no directory has ever been improved by keeping the owner out of it.

Our approach is simple. Give the owner the page they would have built for themselves if they had the time.

## A good Page works while you are busy working

Someone searches for what you sell, in the city you are in. They land on your Page. Inside of fifteen seconds they know what you do, whether you are open, what other people say about you, and how to reach you. That is a customer you never had to go find.

A stale listing does the opposite, quietly. It hands people a number that rings nowhere and hours that were true two summers ago, and they draw the obvious conclusion. They decide you are closed. You never hear about it, because nothing happened. That is what makes it expensive.

## Your turn

Look yourself up the way a stranger would. Search your city and your category, and find your own business.

Then ask it honestly. Is that a Page, or is that a row in a database?

If it is a row, claim it. Claiming takes a few minutes. Everything after that is yours to write.`,
  },
  {
    title: 'Spending on Purpose',
    slug: 'spending-on-purpose',
    subtitle: 'Where you spend decides where the money goes next.',
    authorName: 'The BLACQList Team',
    metaDescription:
      'Buying from a Black-owned business is not a donation. It is a decision about where your dollar goes after it leaves your hand.',
    tags: ['circulation', 'community'],
    publishedOffsetMinutes: 10,
    body: `There is a moment most people have had and then let go of. You are ordering something ordinary, a coffee, a haircut, a birthday cake, and it occurs to you that you have no idea who you just handed your money to.

Nothing went wrong in that transaction. It is just a decision that got made without you.

## Money does not stop when you spend it

Your dollar has a life after it leaves your hand.

It covers part of somebody's shift. That shift covers a rent payment, a tuition bill, an order placed with a supplier down the road. If the business you bought from hires locally, banks locally, and buys from people it actually knows, your dollar takes a longer walk through your own neighborhood before it leaves.

If it does not, the dollar leaves on the first bounce.

We are not going to put a figure on that here. The honest answer is that it depends on your city, your block, and the business, and we would rather tell you the truth than a statistic. What is not in dispute is the direction. Where you spend decides where the money goes next.

## This is not charity

We want to be plain about this, because a lot of people have been trained to hear it the wrong way.

Buying from a Black-owned business is not a donation. It is not a favor, a gesture, or a thing you do for one month a year. It is buying a good haircut from somebody who gives a good haircut.

The BLACQList is not a cause page. It is a directory of businesses that want your money in exchange for something excellent. Support who matters and get your money's worth. Both of those are true at the same time, and neither one has to apologize to the other.

## The version that works is boring

You do not have to overhaul your life to do this, and the people who try usually quit by March.

Pick the two or three things you buy most often. Coffee, food, hair, cleaning, printing, whatever yours actually are. Find one place for each. Then go back.

Repeat business is the part that moves anything. A standing Saturday appointment does more for a shop over a year than one big intentional spend in February ever will, and it is easier on you.

## Your turn

Pick one recurring purchase. Just one, the one you make without thinking about it.

Search it here, in your city. Find a Black-owned business that sells it and go once. If they are good, go back, and save the Page so you can find your way there again without hunting.

That is the whole practice. One line item at a time, on purpose.`,
  },
  {
    // Published last on purpose. This is the founding piece and it takes the hero.
    // author_name is set explicitly: the column defaults to 'The BLACQList Team',
    // and this is the one piece in the set that carries a personal byline.
    // Founder's letter, replaced 2026-11-28 with the text they gave (ticket 292),
    // word for word. Prod was updated by hand the same day; this keeps a re-run
    // from bringing back the old letter.
    title: 'The List I Could Not Find',
    slug: 'the-list-i-could-not-find',
    subtitle: 'A letter from the founder of The BLACQList',
    authorName: 'Chalece DeLaCoudray',
    metaDescription:
      'I spent years turning detective to find a stylist, creators, and a dermatologist who knew my hair and skin. Why I started building the list instead.',
    tags: ['founder', 'why we exist'],
    publishedOffsetMinutes: 0,
    body: `I went looking for the list long before I ever thought about building one.

And, funny enough, it all started with my hair.

I was looking for a hairstylist. Not just someone who could give me a beautiful style for the weekend, but someone who understood my hair, who could help me grow it, maintain it, and care for its health along the way. Someone I could build a relationship with and trust with my hair over time.

For those of us with 4C hair, you probably already understand how difficult that search can be. It's something I'm still navigating today, and my hair has certainly paid the price a few times along the way.

When I wanted to learn more about caring for my hair and skin, finding creators who shared meaningful, reliable information that actually applied to me required another level of research. When I needed a dermatologist who understood melanated skin, I found myself starting an entirely different search from scratch.

And it wasn't for a lack of trying.

Between Atlanta, South Georgia, and Coastal Georgia, I'd spent more time than I'd care to admit turning into a full-fledged detective just to find someone who could meet a fairly ordinary need.

I'd search Google, scroll through Instagram, dig through Facebook groups, read through comment sections, and ask friends who would then ask their friends.

Sometimes, I'd find a screenshot of a recommendation somebody shared years ago. Other times, I'd come across a group thread with forty comments, plenty of enthusiastic recommendations, and not a single address. I'd find beautifully curated roundups of Black-owned businesses, only to discover that half the links no longer worked and some of the businesses had moved, rebranded, or closed.

And after all of that, I still wasn't necessarily any closer to finding what I needed.

What made it even more frustrating was realizing how many other people were doing the exact same thing. We were all sharing recommendations, saving posts, collecting screenshots, and making mental notes of businesses we wanted to support.

Everybody had a list of some kind.

But nobody seemed to have the list.

## The businesses were never the problem.

The people I was looking for were out there. They still are.

There were talented stylists, knowledgeable healthcare professionals, incredible creatives, innovative entrepreneurs, and people who'd spent years becoming exceptionally good at what they do.

I just couldn't consistently find them.

And the more I thought about my own experiences, the more I began to wonder about the people on the other side of those searches.

How many business owners were working tirelessly to build something meaningful, completely unaware that someone just a few miles away was actively looking for exactly what they offered?

How many customers had settled for something that didn't quite meet their needs because they didn't know a better option existed?

How many relationships, opportunities, and transactions never happened simply because two people who needed one another never found each other?

That bothered me.

When businesses are difficult to discover, it can create the impression that they don't exist. But what I'd experienced wasn't necessarily a shortage of businesses, talent, or expertise. It was a disconnect between the people providing those things and the people looking for them.

Word of mouth has always been a beautiful and important part of how we support one another. There's something special about having someone you trust put you on to something good. I don't want us to lose that.

But what happens when you're new to a city? When you're the first person in your circle to need a particular service? When your needs are a little more specific than those of the people around you?

What happens when you don't know somebody who knows somebody?

Word of mouth is powerful, but it shouldn't be the only way we find one another.

## Supporting Black-owned should be easier.

I think a lot about the difference between wanting to do something and having the tools to actually do it.

There are so many of us who genuinely want to be more intentional about where we spend our money. We want to support Black-owned businesses, discover new brands, invest in our communities, and introduce the people we love to the businesses we've come to love.

But we're also living our lives.

We're working, raising families, pursuing degrees, building careers, managing households, and trying to find a little time for ourselves somewhere in between.

Sometimes, we just need to get our hair done. We need someone to fix something in our home, a birthday gift, a good place to eat, or everything on our grocery list before the week starts.

We don't always have an extra hour to research every purchasing decision we make. And we shouldn't have to.

I've often wondered what it would look like if supporting Black-owned businesses were simply a more accessible part of our everyday lives. Not something we had to plan an entire Saturday around or reserve for a special occasion, but something we could do naturally as we went about our day.

What if discovering a Black-owned alternative was just as convenient as discovering any other business?

What if, when we traveled, moved to a new city, or entered a new stage of life, we could find the people, products, and services we needed without having to rebuild our entire network of recommendations?

Those were some of the questions that eventually became the foundation for The BLACQList.

## So, I started building the thing I kept looking for.

I didn't originally set out to build a technology company. I certainly didn't imagine that my search for someone to care for my hair would lead me here.

I just wanted something to exist that didn't.

I wanted a place where I could discover Black-owned businesses, professionals, and creatives without having to piece together information from a dozen different sources. Somewhere I could learn about the people behind those businesses, understand what they offered, and make informed decisions about whether they were right for me.

And I wanted that experience to be available to other people, too.

Maybe your search doesn't start with a hairstylist.

Maybe you're a parent looking for a pediatrician who understands how certain skin conditions present on melanated skin. Maybe you're looking for a therapist who understands the cultural nuances of your experiences, a photographer who knows how to beautifully capture your complexion, or a financial professional who can help your family navigate a new chapter.

Maybe you're simply looking for a really good bakery.

Whatever brings you here, I want The BLACQList to help you find it. And I want you to discover some wonderful things you didn't even know you were looking for along the way.

That's why we've been intentional about building something that goes beyond a traditional directory.

Every business deserves more than a name, a phone number, and a brief description tucked away somewhere on a website. Behind each business are people who've poured their time, resources, creativity, and energy into building something.

They deserve the space to show us what they've built.

That's why businesses on The BLACQList have their own Pages, where they can share their offerings, tell their stories, showcase their work, and build connections with the people discovering them.

It's also why we're intentional about trust and verification. I know what it's like to make a decision based on incomplete, outdated, or unreliable information. Where information is verified, we want you to know it. Where it isn't, we want you to know that, too.

And it's why, although The BLACQList was born in Atlanta, we're building it for communities across the country.

The person looking for a stylist in a small town I've never visited deserves the same opportunity to find what they need as someone living in the middle of a major city.

## There's something bigger we're building toward.

As I continued building The BLACQList, I started thinking about what happens after we find a business.

When we purchase something from a Black-owned business, that transaction is part of a much larger story. That business may employ people in our community, purchase supplies from another business, hire a creative professional, or reinvest its earnings into something new.

And those businesses, in turn, have needs of their own.

What if we could make more of those connections possible? What if we could better understand how our individual purchasing decisions contribute to a larger economic ecosystem?

That's part of the vision behind The Collective, an experience we're building to help visualize the connections within our community and the movement of money throughout it.

I want us to see more than individual businesses standing independently of one another. I want us to see the relationships between them, the opportunities to work together, and the possibilities that emerge when those connections become stronger.

We're also building toward a future where you can shop for physical and digital products from Black-owned businesses, discover alternatives to the things you're already buying, and use intelligent tools to make everyday decisions a little easier.

Imagine bringing your shopping list to The BLACQList and discovering Black-owned alternatives for the items you were already planning to purchase, whether they're available online or somewhere in your own neighborhood.

Imagine being a business owner and discovering Black-owned suppliers, service providers, and potential collaborators just as easily as a customer can discover you.

To me, that's one of the most exciting parts of what we're building.

It's not about asking people to completely rearrange their lives around supporting Black-owned businesses. It's about creating the infrastructure that makes it easier for us to include one another in the lives we're already living.

And there's room for all of us in that vision.

## I hope The BLACQList becomes a place where we can appreciate the fullness of what our community creates.

Black-owned businesses aren't a single category of business. We're building across industries, across disciplines, across generations, and across every imaginable area of interest.

We're scientists, designers, farmers, engineers, educators, artists, healthcare professionals, manufacturers, restaurateurs, developers, and so much more.

There are businesses that have served their neighborhoods for generations and businesses that are just beginning to introduce themselves to the world. There are people building from their kitchen tables, opening their first storefronts, and creating companies with the potential to transform entire industries.

I want there to be room here for all of them.

I also want The BLACQList to be a welcoming space for anyone who wants to discover, appreciate, and support what those businesses have to offer.

You don't have to know everything about the history or economics of Black entrepreneurship to participate. You don't have to get every purchasing decision right, and you don't have to wait until you have more time or money to make a meaningful contribution.

Sometimes, supporting a business looks like making a purchase. Sometimes, it looks like leaving a thoughtful review, sharing a recommendation, making an introduction, or telling someone about a business they would've never discovered on their own.

All of those things matter.

## An invitation to build with us.

We're still early in this journey, and I'd rather be open about that than pretend we've already become everything we aspire to be.

There are businesses we haven't discovered yet, communities we still need to reach, and experiences we'll continue improving as we learn from the people who use them.

That's part of building something that's genuinely meant to serve people. We have to leave room to listen, learn, and grow alongside the community we're building for.

I think of The BLACQList a little like a neighborhood. You can build the streets, create the spaces, and put up all the signs, but it's the people who give it life.

So, I'd love for you to be a part of it.

The next time you're looking for something, whether it's a product, a service, a professional, or somewhere new to spend your afternoon, start here.

If you discover a business you love, share it. If you know of an incredible business we haven't found yet, introduce us. If you own a business, let us get to know what you're building. And if something isn't quite right, tell us that, too.

We need your experiences just as much as we need your support.

More than anything, I hope The BLACQList becomes one of those resources you instinctively reach for. Something you share with a friend who's moving to a new city, send to a family member looking for a particular service, or introduce to someone who's just started a business and is looking for their community.

I hope it becomes a place where you find what you need, discover something unexpected, and leave knowing a little more about the incredible things being built around you.

Because somewhere right now, someone is searching for something that someone else in our community has already worked incredibly hard to create.

I want to help them find each other.

That's where this all started for me. And no matter how much The BLACQList grows, I hope we never lose sight of that.

The list I went looking for all those years ago is the one we're building today.

And I'd love for us to build it together.

In Solidarity,

Chalece D.

Founder, The BLACQList`,
  },
]

// ---------------------------------------------------------------------------
// Guides. Both land in the rail; order between them does not matter.
// ---------------------------------------------------------------------------

const GUIDES: GuideSeed[] = [
  {
    // Ticket 471 (2026-12-23): the founder's new text. Ticket 477: set in the
    // layout marks of board v3.1 (lib/editorial/blocks.ts). The words are the
    // same except the added labels, notes and captions, and the update line,
    // which says "soon" until ticket 478. The CTA points at /discover so it
    // works on every host; the sign-off is part of the end band.
    title: 'How to Write a Review That Helps Someone Decide',
    slug: 'reviews-that-do-real-work',
    subtitle:
      'Two honest sentences can help someone discover their new favorite business. Here’s what makes a review worth reading, why we protect honest criticism, and where The BLACQList draws the line.',
    description: null,
    metaDescription:
      'Two honest sentences can help someone discover their new favorite business. Here’s what makes a review worth reading, why we protect honest criticism, and where The BLACQList draws the line.',
    city: null,
    publishedOffsetMinutes: 15,
    coverImagePath: '/images/editorial/notebook-and-laptop.webp',
    sections: [
      {
        heading: 'A review is a favor you do for a stranger.',
        body: `:::summary
- Say what you bought, and what the pictures can’t show.
- Pick the stars that fit. The details do the deciding.
- Negative reviews are welcome here. Keep them fair.
:::

:::jump
- A Favor for a Stranger
- What You Bought
- What Pictures Can’t Show
- Stars vs Details
- Negative Reviews
- What We Take Down
- To Business Owners
- Think of One Business
:::

Think about the last time you were looking for a new hairstylist, a mechanic you could trust, or somewhere to take somebody you really wanted to impress.

You probably looked at the stars. Then you went straight to the reviews.

You scrolled past the “Amazing!” and the “Highly recommend!” until you found somebody who answered the question you actually had.

Somebody who had your hair texture. Somebody who needed the same repair. Somebody who could tell you whether the restaurant was intimate enough for a date or loud enough to lose your voice over dinner.

**That person helped you make a decision without ever meeting you.**

That’s the power of a good review. And on The BLACQList, it’s one of the simplest ways we can help each other spend our money more intentionally.

![A braider at work, cornrowing a client’s hair](/images/editorial/braiding-chair.webp "Somebody who works well with your hair texture.")`,
      },
      {
        heading: 'Tell us what you spent your money on.',
        body: `The easiest way to make a review more useful is to get specific about what you bought.

Consider the difference.

:::compare
### Vague
> ⭐⭐⭐⭐⭐
> Great food! Definitely coming back.
Nice to read. Tells a stranger nothing.
### Specific
And then there’s this.
> ⭐⭐⭐⭐⭐
> The oxtails were falling off the bone, the mac and cheese was baked just right, and the portions were enough for lunch the next day. Get there early on Sundays because the wait is real.
What to order, what to expect, when to go.
:::

Now somebody knows what to order, what to expect, and when to get there.

The same goes for services.

:::compare
### Specific, for a Service
> ⭐⭐⭐⭐⭐
> I went in for a retwist and style on my shoulder-length locs. Three weeks later, my parts were still clean, my scalp felt good, and the style was holding up beautifully.
:::

For somebody who’s been looking for a loctician for six months, those details might be enough to finally book an appointment.

**A good review doesn’t have to be long. It just has to say something.**`,
      },
      {
        heading: 'Tell us what the pictures can’t.',
        body: `A beautiful website can show you the space. A product photo can show you the packaging. A menu can tell you what’s available.

Your experience fills in everything else.

![A calm living room with a cream sofa](/images/editorial/zinga-interior-design.webp "The photo shows the space. It can’t tell you if it arrived on time.")
![Denim, tan heeled boots and a knit sweater laid flat](/images/editorial/leather-and-denim.webp "The photo shows the fabric. It can’t tell you if it fits true to size.")

:::questions
- Was parking easy, or should you give yourself an extra 20 minutes?
- Could you comfortably have a conversation over dinner?
- Do they actually take walk-ins?
- Did the stylist understand how to care for your 4C hair?
- Did the clothing fit true to size?
- Did your order arrive when they said it would?
- Was the space accessible for someone with limited mobility?
- Did they accommodate your dietary restrictions without making you feel like an inconvenience?
- When something went wrong, how did they handle it?
:::

These are the things we ask our friends before we spend our money somewhere new.

They’re also the things we rarely find in a business description.

:::tip
Write the review the way you’d answer a friend who texted you, “Okay, but how was it really?”
:::`,
      },
      {
        heading: 'The stars get our attention. The details help us decide.',
        body: `A five-star rating might get someone to open a business’s Page. What you write underneath it could be the reason they walk through the door.

And sometimes, a three-star review can do the same thing.

Imagine reading this.

> ⭐⭐⭐
> The food was excellent, but the music was a little too loud for me, and the atmosphere was much livelier than I expected. Probably wouldn’t come back for a quiet dinner.

Somebody planning a birthday dinner with twelve of their closest friends just found exactly what they were looking for.

That’s the beauty of context. What didn’t work for you might be precisely what someone else wants.

Choose the rating that honestly reflects your experience. Then give people enough information to decide for themselves.

:::screen
![The review form: four star rows that average into Overall, a title box and a review box](/images/editorial/screen-review-form.webp "The form on every business page, once you sign in. Sample page, made-up data.")
![](/images/editorial/screen-review-form-phone.webp)
### Rate what applies. Your Overall is the average. {0 0.4}
Quality, Service, Value and Atmosphere each get their own stars. Three stars can still help someone decide.
### Title it with what you bought. {56 57.2}
“Retwist and style on shoulder-length locs.”
### Say what the photos can’t show. {71.5 72.5}
The parking, the noise, the fit, how they handled a problem.
[Find a Business to Review](/discover)
:::`,
      },
      {
        heading: 'Yes, you can leave a negative review here.',
        body: `Let’s address something that’s especially important to us as a platform dedicated to Black-owned businesses.

:::pull
Supporting Black-owned businesses and holding them accountable can coexist.
:::

You don’t have to choose between supporting your community and being honest about how you were treated or what you received in exchange for your money.

You work hard for your money. You deserve to feel good about where you spend it.

And Black business owners deserve the opportunity to hear meaningful feedback, address concerns, and earn the trust of the people they serve.

If you had a bad experience, we want you to feel comfortable sharing it.

We simply ask that you share it fairly.

### Stick to what happened.

There’s a meaningful difference between these two reviews.

:::compare
### Vague
> They don’t care about their customers. Completely unprofessional.
A feeling, nothing to act on.
### Specific
And this one.
> My appointment was scheduled for 10 a.m. I arrived 15 minutes early and wasn’t seen until 11:20. No one communicated the delay or offered to reschedule, and I had to rearrange the rest of my morning.
Something to weigh, and something to fix.
:::

The second review gives a prospective customer something to consider and a business owner something specific to address.

### Give us a sense of when it happened.

Businesses change. Staff changes. Management changes. Policies change.

An experience you had last Tuesday carries different context from one you had three years ago. Even an approximate timeframe helps someone understand how relevant your experience might be today.

### Come back and tell us how it ended.

Did the owner reach out? Was your order replaced? Did someone apologize, issue a refund, or make a meaningful effort to resolve the issue?

Soon you’ll be able to add an update under your review. You won’t have to erase your original experience or change your rating.

How a business responds when something goes wrong is valuable information in its own right.

Sometimes, that’s the part of the review that earns someone’s trust.

---`,
      },
      {
        heading: 'What we’ll take down. And what we won’t.',
        body: `Trust is one of the most valuable things we can build at The BLACQList. That means being transparent about how we moderate reviews, even when the feedback is uncomfortable.

:::columns
### What we remove
- **Spam and advertising**, including unsolicited promotions disguised as reviews.
- **Hate speech, harassment, slurs, and threats.**
- **Doxxing and the disclosure of personal information**, including private contact information and home addresses.
- **Demonstrably fake reviews**, including coordinated review campaigns and competitor sabotage.
- **Self-reviews** from business owners reviewing their own businesses.
### What we won’t remove simply because of it
- A one-star rating.
- An unfavorable opinion.
- An honest account of poor customer service.
- A disappointing experience with a product or service.
- Feedback a business owner disagrees with.
- A negative review a business owner asks us to remove.
:::

If a review follows our guidelines, being critical is never grounds for removal.

**Every honest negative review we protect makes every positive review on this platform mean more.**

That’s a commitment we make to the people using The BLACQList and the businesses building their reputations here.`,
      },
      {
        heading: 'A word to business owners.',
        body: `We know how much of yourself goes into building a business.

The long nights. The personal investments. The sacrifices nobody sees. The countless things you get right that never make it into a review.

Reading a negative review about something you’ve poured yourself into can be difficult.

It can also be an opportunity.

If you reply to a review, use your own voice.

:::screen
![A review of a café, and the owner’s reply under it saying what they changed](/images/editorial/screen-owner-reply.webp "An owner’s reply under a review. Sample page, made-up data.")
![](/images/editorial/screen-owner-reply-phone.webp)
- Acknowledge the concern.
- Offer context where it’s helpful.
- Explain what you’re doing to address it.
:::

And remember that the person who left the review is only one member of your audience.

Every prospective customer who comes across that exchange gets to see how you conduct business when things don’t go according to plan.

A thoughtful response can earn the trust of someone who hasn’t spent a single dollar with you yet.`,
      },
      {
        heading: 'Before you go, think of one business.',
        body: `:::lines
- The Black-owned restaurant where they already know your order.
- The barber you’ve followed through three different shops.
- The woman who makes the body butter you’ve been ordering for years.
- The accountant who finally helped you understand your taxes.
- The bookstore you tell everybody about.
:::

![A person browsing books in a bookstore](/images/editorial/afrofuturist-bookshop.webp)

You probably already have a name in mind.

Somewhere, somebody is looking for exactly what you’ve already found. They might be searching through old Facebook posts, digging through Instagram comments, or asking the group chat for a recommendation.

You could make their search a little easier.

Find that business on The BLACQList and leave two sentences.

**What did you buy, and what’s one thing you wish you’d known before your first visit or purchase?**

That’s it.

Word of mouth has carried Black businesses for generations. Every recommendation passed across a kitchen table, shared in a barbershop, or dropped into a group chat has helped somebody discover a business they might never have found otherwise.

Imagine what happens when those recommendations become searchable, accessible, and available to people across the country.

That’s part of what we’re building here.

:::end
And it starts with you.
[Find a Business & Leave a Review](/discover)
:::`,
      },
    ],
  },
  {
    title: 'Start Here: Your First Week as an Owner',
    slug: 'start-here-your-first-week-as-an-owner',
    subtitle: 'Find your business, claim it, and set it up so people can actually find you.',
    description:
      'A week-one walkthrough for business owners. What to do first, what can wait, and how trust is earned here.',
    metaDescription:
      'The first week on The BLACQList, in order. Find your business, claim your Page, fill in what makes you findable, and understand how verification works.',
    city: null,
    publishedOffsetMinutes: 5,
    sections: [
      {
        heading: 'Day one, look yourself up before you add anything',
        body: `Start by searching for your own business by name, then by your category and city.

There is a good chance you are already here. We built the directory to be useful before every owner arrives, so a lot of businesses are listed and waiting for the person who runs them.

If you find yourself, do not add a second entry. Duplicates split your reviews and confuse customers, and cleaning them up later is a chore neither of us needs. Claim the one that exists.

If you genuinely are not here, add your business. A person reviews new submissions before they go live, so it will not appear the instant you hit submit. That review is the reason the directory is worth trusting, and it applies to everybody.`,
      },
      {
        heading: 'Claim your Page',
        body: `Claiming is the door. Almost nothing else on this list is available until you walk through it.

Find your business and use the claim option on the Page. You are telling us you own or represent this business, and we check that before we hand you the keys. Once the claim is approved, your Page moves from unclaimed to claimed, and it becomes yours to edit.

What that gets you, immediately: you update your own information and you add your own photos.`,
      },
      {
        heading: 'Fill in the boring fields, because they are the findable ones',
        body: `This is the least glamorous hour of your week and the highest return.

Get your hours right, including the ones you actually keep, not the ones on the door from 2022. Get your phone and email right. Put your website in. Get your address and city right, because that is how you show up when somebody searches near them.

Then write your description like a person. Not a mission statement. What you make, who you are, what you are known for. Someone deciding whether to drive across town should be able to read it once and know.

Pick your category carefully too. Being in the right category is most of being found at all.`,
      },
      {
        heading: 'Photos, and the one photo people actually need',
        body: `Add real photos. Not stock, not a screenshot of your flyer.

The one everybody forgets is the shot that helps somebody arrive. Your storefront from the sidewalk, or the entrance they will be standing in front of holding a phone, confused. That photo prevents more lost customers than any hero image.

After that: what you sell, in good light. The room, so people know what they are walking into. You, if you are comfortable, because people buy from people.

Three good photos beat twelve blurry ones. You can always add more later.`,
      },
      {
        heading: 'Ask for your first reviews, out loud',
        body: `Nobody reviews a business they were not asked to review. This is true everywhere, and it is not a flaw in you.

So ask. Not a campaign, not a discount, just a sentence to the customers who already like you. Tell them you are on The BLACQList now, and ask them to say what they actually think.

Do not buy reviews and do not write your own. We remove both, and it is not a close call. Beyond the policy, a page of obviously purchased praise reads as exactly that, and it costs you the trust you were trying to buy.

Real reviews come in slower. They are also the only ones that do anything.`,
      },
      {
        heading: 'Verification, when you are ready for it',
        body: `Claimed says you told us this is yours. Verified says we checked.

You start verification from your dashboard once your Page is claimed. You upload documents, and a human reads them.

What clears the bar: two independent signals, and one of them has to connect you personally to the business. Business registration or an LLC filing. An EIN or tax document. A utility bill, lease, or bank statement at the listed address from within the last year. At least one of those has to have your name on it, or a document has to tie you to the entity.

What does not clear it: anything you made yourself. A website screenshot, a social profile, a business card, an invoice you wrote. Three documents proving the business exists but never naming you prove the business exists. They do not prove it is yours.

If we cannot verify you, we tell you which document is missing, not "insufficient evidence." Send that one in and try again.`,
      },
      {
        heading: 'Certified is computed, not granted',
        body: `There is one more tier above verified, and no one can hand it to you. Not us, not anybody. It is calculated.

A Page becomes certified when all of it is true at once: it is verified, it is published, it has at least five published reviews, its average rating is at least 3.5, at least ninety days have passed since your claim was approved, and your business details are complete.

We are telling you the criteria so nobody has to wonder, and so nobody wastes time asking to be moved up the list. There is no line. Certified is tenure plus community weight, and the only way to it is to keep doing the work in front of you.`,
      },
      {
        heading: 'Your first week, in order',
        body: `Day one. Search for your business. Claim it if it is here, add it if it is not.

Day two. Once your claim is approved, fix your hours, phone, address, and category. Write your description.

Day three. Add three real photos, and make one of them the storefront.

Day four. Ask five customers who already like you to leave an honest review.

Day five. Start verification from your dashboard if you have your documents handy. If you do not, this is the week to go find them.

Then get back to running your business. Come back when a review lands, and read it.`,
      },
    ],
  },
]

// ---------------------------------------------------------------------------

const RUN_AT = Date.now()

function publishedAt(offsetMinutes: number): string {
  return new Date(RUN_AT - offsetMinutes * 60_000).toISOString()
}

async function seedArticle(a: ArticleSeed): Promise<boolean> {
  const row = {
    title: a.title,
    slug: a.slug,
    subtitle: a.subtitle,
    body: a.body,
    author_name: a.authorName,
    meta_description: a.metaDescription,
    tags: a.tags,
    status: 'published',
    published_at: publishedAt(a.publishedOffsetMinutes),
  }

  if (DRY_RUN) {
    console.log(`[dry-run] article "${a.slug}" — published_at ${row.published_at}, by ${a.authorName}`)
    return true
  }

  const { error } = await supabase
    .from('editorial_articles')
    .upsert(row, { onConflict: 'slug' })
    .select('id')
    .single()

  if (error) {
    console.error(`[${a.slug}] Failed to upsert article:`, error.message)
    return false
  }
  console.log(`[${a.slug}] published ${row.published_at} — by ${a.authorName}`)
  return true
}

async function seedGuide(g: GuideSeed): Promise<boolean> {
  const row = {
    title: g.title,
    slug: g.slug,
    subtitle: g.subtitle,
    description: g.description,
    meta_description: g.metaDescription,
    city: g.city,
    status: 'published',
    published_at: publishedAt(g.publishedOffsetMinutes),
    ...(g.coverImagePath ? { cover_image_path: g.coverImagePath } : {}),
  }

  if (DRY_RUN) {
    console.log(`[dry-run] guide "${g.slug}" — ${g.sections.length} sections`)
    return true
  }

  const { data: guideRow, error: guideErr } = await supabase
    .from('guides')
    .upsert(row, { onConflict: 'slug' })
    .select('id')
    .single()

  if (guideErr || !guideRow) {
    console.error(`[${g.slug}] Failed to upsert guide:`, guideErr?.message)
    return false
  }
  const guideId = guideRow.id as string

  // Replace sections so a re-run restores the intended set rather than doubling it.
  const { error: delErr } = await supabase.from('guide_sections').delete().eq('guide_id', guideId)
  if (delErr) {
    console.error(`[${g.slug}] Failed to clear sections:`, delErr.message)
    return false
  }

  const { error: secErr } = await supabase.from('guide_sections').insert(
    g.sections.map((s, i) => ({
      guide_id: guideId,
      heading: s.heading,
      body: s.body,
      display_order: i + 1,
    }))
  )
  if (secErr) {
    console.error(`[${g.slug}] Failed to insert sections:`, secErr.message)
    return false
  }

  console.log(`[${g.slug}] published — ${g.sections.length} sections written`)
  return true
}

async function verify(): Promise<void> {
  const [articlesRes, guidesRes] = await Promise.all([
    supabase
      .from('editorial_articles')
      .select('title, author_name, published_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false }),
    supabase.from('guides').select('title').eq('status', 'published'),
  ])

  const articles = articlesRes.data ?? []
  const guides = guidesRes.data ?? []
  const hero = articles[0]

  console.log('\n--- Verification (reads the same queries the homepage runs) ---')
  console.log(`Published articles: ${articles.length}   (BlacqlightFeature needs >= 1)`)
  console.log(`Published guides:   ${guides.length}`)
  console.log(`Rail cards:         ${articles.length - 1 + guides.length}   (EditorialRail needs >= 3 combined)`)

  if (hero) {
    console.log(`\nHomepage hero: "${hero.title}" by ${hero.author_name}`)
    if (hero.title !== 'The List I Could Not Find') {
      console.warn('WARNING: the hero is not the founding piece. Check published_at ordering.')
    }
    if (hero.author_name === 'The BLACQList Team' && hero.title === 'The List I Could Not Find') {
      console.warn('WARNING: the founding piece lost its byline. author_name fell back to the default.')
    }
  } else {
    console.warn('WARNING: no published article. The homepage feature will render nothing.')
  }

  if (articles.length + guides.length < 3) {
    console.warn('WARNING: fewer than 3 published pieces. The editorial rail will not render.')
  }
}

async function main(): Promise<void> {
  if (!DRY_RUN) console.log('Seeding editorial launch set...\n')

  let ok = true
  for (const a of ARTICLES) ok = (await seedArticle(a)) && ok
  for (const g of GUIDES) ok = (await seedGuide(g)) && ok

  if (DRY_RUN) {
    console.log('\nDry run complete. Nothing was written.')
    console.log('To publish, re-run the same command with --dry-run replaced by --yes.')
    return
  }

  await verify()

  if (!ok) {
    console.error('\nOne or more pieces failed. Fix the error above and re-run; the script is idempotent.')
    process.exit(1)
  }
  console.log('\nEditorial launch set complete.')
}

void main()
