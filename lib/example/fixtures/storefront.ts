import type { EntityPageData, HoursOverride } from '@/types'
import { futureDateKey } from '@/lib/listings/hoursOverrides'
import {
  ATLANTA,
  DEMO_VIDEOS_THREE,
  EXAMPLE_EMAIL,
  EXAMPLE_NAME,
  EXAMPLE_OWNER_ID,
  EXAMPLE_SITE,
  asset,
  attributeGroup,
  faqs,
  futureIso,
  gallery,
  hiringRole,
  image,
  isDayOfWeek,
  isWeekday,
  pickDay,
  relatedEntities,
  reviews,
  socials,
  thanksgivingOffset,
  weeklyHours,
} from './shared'

const DESCRIPTION = [
  'Sample & Co. is a neighbourhood café and small-batch roastery in Atlanta’s Old Fourth Ward. We opened in 2014 with a two-group espresso machine, a borrowed pastry case and a simple idea: coffee should taste like where it came from, and the room it is served in should feel like somebody’s front porch.',
  'Our beans are sourced directly from family farms in Ethiopia, Colombia and Rwanda and roasted on site every Tuesday and Friday. The kitchen turns out a short brunch menu — shrimp and grits, sweet potato waffles, a very serious biscuit — and the pastry case changes with whatever the bakers felt like at five in the morning.',
  'The back room hosts cuppings, open-mic nights and the occasional supper club, and on weekday afternoons the main room is the quietest in the neighbourhood. Bring your laptop; stay for lunch.',
].join('\n\n')

const GALLERY = gallery('cafe', [
  [
    'cafe-interior.webp',
    'The main room at opening time, with morning light across the long table',
    'Interior',
  ],
  ['cafe-counter.webp', 'The espresso bar and pastry case', 'Interior'],
  ['cafe-latte.webp', 'Oat-milk latte with a rosetta pour', 'Drinks'],
  [
    'cafe-pastries.webp',
    'Thursday’s pastry case: croissants, scones and sweet potato hand pies',
    'Food',
  ],
  ['cafe-brunch.webp', 'Shrimp and grits from the weekend brunch menu', 'Food'],
  ['cafe-pour-over.webp', 'Single-origin pour-over at the brew bar', 'Drinks'],
  [
    'cafe-beans.webp',
    'Freshly roasted Ethiopia Guji beans cooling after the Friday roast',
    'Roastery',
  ],
  ['cafe-patio.webp', 'The side patio on a spring afternoon', 'Interior'],
  ['cafe-espresso.webp', 'A shot of our house espresso blend', 'Drinks'],
  ['cafe-croissant.webp', 'Butter croissant, baked each morning', 'Food'],
  ['cafe-window-seat.webp', 'The window seat, the best spot in the house', 'Interior'],
  ['cafe-cold-brew.webp', 'Cold brew on tap, served over ice', 'Drinks'],
])

/**
 * The sample's dated items, as days after `now`. Each pick skips public
 * holidays and the days already used, so the cupping is on a Saturday, the
 * staff holiday and night market are weekdays, and the 7 pm open mic falls on
 * the night-market late opening, inside opening hours (ticket 204).
 */
function sampleDays(now: Date) {
  const tg = thanksgivingOffset(now)
  const cupping = pickDay(now, 7, isDayOfWeek(6), [tg, tg + 1])
  const staffHoliday = pickDay(now, 6, isWeekday, [tg, tg + 1, cupping])
  const nightMarket = pickDay(now, 20, isWeekday, [tg, tg + 1, staffHoliday, cupping])
  return { cupping, staffHoliday, nightMarket }
}

/** Thanksgiving closed and the day after short, when they fall in the next 30 days. */
function thanksgivingOverrides(now: Date): HoursOverride[] {
  const tg = thanksgivingOffset(now)
  if (tg < 1 || tg + 1 > 30) return []
  return [
    { date: futureDateKey(now, tg), closed: true, open: null, close: null, label: 'Thanksgiving' },
    {
      date: futureDateKey(now, tg + 1),
      closed: false,
      open: '08:00',
      close: '18:00',
      label: 'Day after Thanksgiving',
    },
  ]
}

export function storefrontEntity(now: Date): EntityPageData {
  const DAYS = sampleDays(now)
  return {
    id: 'example-storefront',
    entity_type: 'restaurant',
    name: EXAMPLE_NAME,
    slug: 'sample-and-co',
    tagline: 'Neighbourhood café, small-batch roastery and brunch spot in Old Fourth Ward',
    meta_title: 'Sample & Co. — Café & Roastery in Atlanta, GA',
    meta_description:
      'Single-origin coffee roasted on site, weekend brunch and a back room for events. Open daily from 7 am in Atlanta’s Old Fourth Ward.',
    noindex: true,
    category: { name: 'Cafes & Coffee', slug: 'cafes-coffee' },
    city: { ...ATLANTA },
    location_type: 'physical',
    trust_tier: 'verified',
    tier: 'premium',
    ownership_label: 'black_owned',
    primary_level: 'maker',
    extra_levels: ['local'],
    open_to_partnerships: true,
    messaging: { mode: 'compose', href: '#send-message' },
    is_featured: true,
    featured_bucket: 'restaurant',
    is_sponsored: false,
    logo_path: null,
    cover_image_path: asset('cafe-main-room.webp'),
    avg_rating: 4.8,
    review_count: 48,
    save_count: 312,
    owner_user_id: EXAMPLE_OWNER_ID,
    details: {
      description: DESCRIPTION,
      hours: weeklyHours(['07:00', '18:00'], ['08:00', '17:00']),
      address: '123 Example Street NE',
      address_line2: 'Suite A',
      city_name: 'Atlanta',
      state_abbr: 'GA',
      zip: '30312',
      phone: '(404) 555-0123',
      email: EXAMPLE_EMAIL,
      website_url: EXAMPLE_SITE,
      social: socials('testbusiness123'),
      cta_type: 'order',
      cta_url: `${EXAMPLE_SITE}/order`,
      cta_label_override: null,
      ships_nationwide: true,
      founded_year: 2014,
      price_range: '$$',
      accepts_reservations: true,
      videos: DEMO_VIDEOS_THREE,
      lat: 33.7627,
      lng: -84.366,
      services: [
        {
          id: 'svc-1',
          name: 'House espresso',
          description: 'Double shot of our seasonal blend.',
          price: '$3.50',
          group: 'Coffee',
        },
        {
          id: 'svc-2',
          name: 'Oat-milk latte',
          description: '12 oz, any milk.',
          price: '$5.50',
          group: 'Coffee',
        },
        {
          id: 'svc-3',
          name: 'Single-origin pour-over',
          description: 'Ask what’s on the brew bar today.',
          price: '$6',
          group: 'Coffee',
        },
        {
          id: 'svc-4',
          name: 'Cold brew',
          description: '20-hour steep, served over ice.',
          price: '$5',
          group: 'Coffee',
        },
        {
          id: 'svc-5',
          name: 'Shrimp & grits',
          description: 'Stone-ground grits, Cajun shrimp, scallion butter.',
          price: '$16',
          group: 'Brunch',
        },
        {
          id: 'svc-6',
          name: 'Sweet potato waffle',
          description: 'With whipped honey butter and candied pecans.',
          price: '$13',
          group: 'Brunch',
        },
        {
          id: 'svc-7',
          name: 'The biscuit',
          description: 'Buttermilk biscuit, fried chicken, hot honey.',
          price: '$12',
          group: 'Brunch',
        },
        {
          id: 'svc-8',
          name: 'Butter croissant',
          description: 'Baked every morning.',
          price: '$4',
          group: 'Pastry',
        },
        {
          id: 'svc-9',
          name: 'Sweet potato hand pie',
          description: 'Seasonal. Sells out by noon.',
          price: '$4.50',
          group: 'Pastry',
        },
        {
          id: 'svc-10',
          name: 'Back-room buyout',
          description: 'Seats 24. Coffee service and pastries included.',
          price: 'From $350',
          group: 'Events & catering',
        },
        {
          id: 'svc-11',
          name: 'Office coffee catering',
          description: 'Carafes, cups and pastries delivered within 5 miles.',
          price: 'From $120',
          group: 'Events & catering',
        },
      ],
    },
    event: null,
    job: null,
    organizerEvents: [
      {
        id: 'cafe-event-1',
        name: 'Saturday cupping: three Ethiopias',
        url: `/${ATLANTA.slug}/event/example-cupping-ethiopia`,
        starts_at: futureIso(now, DAYS.cupping, 10),
        is_online: false,
        venue_name: 'Sample & Co. back room',
        city_name: 'Atlanta',
      },
      {
        id: 'cafe-event-2',
        name: 'Open-mic night',
        url: `/${ATLANTA.slug}/event/example-open-mic`,
        starts_at: futureIso(now, DAYS.nightMarket, 19),
        is_online: false,
        venue_name: 'Sample & Co.',
        city_name: 'Atlanta',
      },
    ],
    attributes: [
      attributeGroup('Identity & Ownership', ['Black-Owned', 'Woman-Owned', 'Family-Owned']),
      attributeGroup('Service Options', [
        'Dine-in',
        'Takeout',
        'Curbside pickup',
        'Delivery',
        'Catering',
      ]),
      attributeGroup('Accessibility', [
        'Wheelchair-accessible entrance',
        'Accessible restroom',
        'Accessible seating',
      ]),
      attributeGroup('Payment', ['Credit cards', 'Apple Pay', 'SNAP/EBT', 'Cash']),
      attributeGroup('Amenities', [
        'Free Wi-Fi',
        'Outdoor seating',
        'Good for working',
        'Dog-friendly patio',
      ]),
      attributeGroup('Dietary', ['Vegan options', 'Gluten-free options', 'Halal']),
    ],
    links: [
      { id: 'cafe-link-1', type: 'website', url: EXAMPLE_SITE, label: null },
      { id: 'cafe-link-2', type: 'menu', url: `${EXAMPLE_SITE}/menu`, label: null },
      { id: 'cafe-link-3', type: 'order', url: `${EXAMPLE_SITE}/order`, label: null },
      {
        id: 'cafe-link-4',
        type: 'booking',
        url: `${EXAMPLE_SITE}/reserve`,
        label: 'Reserve the back room',
      },
    ],
    faqs: faqs('cafe', [
      [
        'Do you take reservations?',
        'Walk-ins for tables of up to six. For larger groups or the back room, send a request from this page or call us.',
      ],
      [
        'Is there parking?',
        'There is a free lot behind the building with eight spaces, and street parking on Example Street is free after 6 pm and on Sundays.',
      ],
      [
        'Do you ship coffee?',
        'Yes. Whole-bean bags ship nationwide, roasted to order and in the mail within two days of the Friday roast.',
      ],
      [
        'Can I work from the café?',
        'Please do. The long table by the window has outlets, and the Wi-Fi is free. We ask laptops to move to the long table on weekend mornings when brunch is busy.',
      ],
      [
        'Do you have decaf?',
        'A Colombian Swiss-water decaf is always on espresso and as a pour-over.',
      ],
      ['Are dogs allowed?', 'On the patio, yes. Water bowls are by the side door.'],
    ]),
    buttons: [
      { id: 'cafe-btn-1', href: `${EXAMPLE_SITE}/gift-cards`, label: 'Gift cards' },
      { id: 'cafe-btn-2', href: `${EXAMPLE_SITE}/menu.pdf`, label: 'Full menu (PDF)' },
      { id: 'cafe-btn-3', href: `${EXAMPLE_SITE}/catering`, label: 'Catering' },
    ],
    related: relatedEntities('restaurant', [
      {
        name: 'Sample Bakery',
        slug: 'sample-bakery',
        tagline: 'Sourdough, laminated pastry and a very good cinnamon roll',
        category: { name: 'Bakeries', slug: 'bakeries' },
        avg_rating: 4.7,
        review_count: 31,
      },
      {
        name: 'Sample Juice Bar',
        slug: 'sample-juice-bar',
        tagline: 'Cold-pressed juice and smoothie bowls',
        category: { name: 'Juice Bars', slug: 'juice-bars' },
        avg_rating: 4.6,
        review_count: 19,
      },
      {
        name: 'Sample Soul Kitchen',
        slug: 'sample-soul-kitchen',
        tagline: 'Sunday dinner, every day',
        category: { name: 'Restaurants', slug: 'restaurants' },
        avg_rating: 4.9,
        review_count: 112,
      },
    ]),
    images: GALLERY,
    reviews: reviews('cafe', now, [
      {
        reviewer: 'Jasmine R.',
        rating: 5,
        title: 'The pour-over is worth the wait',
        body: 'Came in on a Saturday for the cupping and stayed for brunch. The Guji pour-over tasted like blueberries and the biscuit is the best in the neighbourhood. Staff remembered my name on the second visit.',
        daysAgo: 4,
        criteria: [
          ['Food & drink', 5],
          ['Service', 5],
          ['Atmosphere', 5],
          ['Value', 4],
        ],
        photos: [
          [
            'cafe-review-pour-over.webp',
            'A steel pour-over dripper on a glass server of fresh coffee, beside a gooseneck kettle at the brew bar.',
          ],
          [
            'cafe-review-shrimp-grits.webp',
            'A bowl of shrimp and grits in a red sauce, topped with chives.',
          ],
          [
            'cafe-review-latte.webp',
            'A latte in a green-handled cup on a round wooden table, beside a black card reading "Thanks!".',
          ],
          [
            'cafe-review-pastry-case.webp',
            'Croissants and scones on trays at a bakery counter, with loaves on the shelves behind.',
          ],
        ],
        ownerResponse:
          'Thank you, Jasmine! The Guji is back on the brew bar through the end of the month. See you Saturday.',
        verified: true,
      },
      {
        reviewer: 'Marcus T.',
        rating: 5,
        title: 'My Tuesday office',
        body: 'Fast Wi-Fi, outlets at every seat on the long table, and nobody rushes you. The cold brew is dangerously smooth. Only wish they opened earlier on Sundays.',
        daysAgo: 11,
        criteria: [
          ['Food & drink', 5],
          ['Service', 5],
          ['Atmosphere', 5],
          ['Value', 5],
        ],
      },
      {
        reviewer: 'Dana W.',
        rating: 4,
        title: 'Great coffee, brunch gets busy',
        body: 'Coffee and pastries are excellent. Brunch on a Sunday meant a 25-minute wait for a table, but the shrimp and grits made up for it. Go early.',
        daysAgo: 19,
        criteria: [
          ['Food & drink', 5],
          ['Service', 4],
          ['Atmosphere', 4],
          ['Value', 4],
        ],
        ownerResponse:
          'Thanks for the honest note, Dana. We added a second host on Sunday mornings and the back room now opens for brunch overflow.',
      },
      {
        reviewer: 'Kofi A.',
        rating: 5,
        title: 'Hosted our team offsite here',
        body: 'Booked the back room for twelve people. Coffee service was seamless, the pastries disappeared in minutes, and the room was quiet enough for a working session.',
        daysAgo: 33,
        criteria: [
          ['Food & drink', 5],
          ['Service', 5],
          ['Atmosphere', 5],
          ['Value', 5],
        ],
        verified: true,
      },
    ]),
    reviewCriteria: [
      { id: 'crit-food', name: 'Food & drink' },
      { id: 'crit-service', name: 'Service' },
      { id: 'crit-atmosphere', name: 'Atmosphere' },
      { id: 'crit-value', name: 'Value' },
    ],
    reviewCriteriaAverages: [
      { name: 'Food & drink', average: 4.9, count: 48 },
      { name: 'Service', average: 4.8, count: 48 },
      { name: 'Atmosphere', average: 4.8, count: 46 },
      { name: 'Value', average: 4.5, count: 45 },
    ],
    // ── Premium sections (ticket 184) ──
    logo: image('logo-cafe.png', `${EXAMPLE_NAME} logo`),
    team: [
      {
        id: 'cafe-team-1',
        isFounder: true,
        name: 'Amara Johnson',
        role: 'Owner & head roaster',
        bio: 'Opened the café in 2014 after a decade in specialty coffee. Roasts every Tuesday and Friday.',
        photo: null,
      },
      {
        id: 'cafe-team-2',
        name: 'Devon Carter',
        role: 'Head barista',
        bio: 'Runs the brew bar and trains every new hire. Latte-art competition finalist.',
        photo: null,
      },
      {
        id: 'cafe-team-3',
        name: 'Simone Baptiste',
        role: 'Pastry chef',
        bio: 'In at five, out by one. Responsible for the hand pies.',
        photo: null,
      },
      {
        id: 'cafe-team-4',
        name: 'Luis Ortega',
        role: 'Events & catering',
        bio: 'Books the back room and gets the carafes where they need to be.',
        photo: null,
      },
    ],
    orderLinks: [
      { platform: 'doordash', label: 'DoorDash', url: 'https://www.doordash.com/store/example' },
      { platform: 'ubereats', label: 'Uber Eats', url: 'https://www.ubereats.com/store/example' },
    ],
    findUsAt: [
      {
        id: 'cafe-stockist-1',
        chainSlug: null,
        name: 'Sample Grocer',
        nationwide: false,
        position: 0,
        cities: ['Atlanta, GA', 'Decatur, GA'],
        zips: ['30318', '30308'],
      },
      {
        id: 'cafe-stockist-2',
        chainSlug: null,
        name: 'Sample Corner Market',
        nationwide: false,
        position: 1,
        cities: ['Atlanta, GA'],
        zips: [],
      },
    ],
    deals: [
      {
        id: 'cafe-deal-1',
        title: 'Free pastry with any pour-over',
        description: 'Weekdays before 10 am.',
        code: null,
        terms: 'One per visit. Dine-in only.',
        endsAt: futureIso(now, 30),
      },
      {
        id: 'cafe-deal-2',
        title: '15% off whole-bean bags online',
        description: 'Stock up on the Friday roast.',
        code: 'ROAST15',
        terms: 'Online orders of two bags or more. Cannot be combined with subscriptions.',
        endsAt: futureIso(now, 45),
      },
    ],
    booking: {
      prompt: 'Reserve a table for a group, or book the back room for a private event.',
      askDate: true,
      askPartySize: true,
    },
    locations: [
      {
        id: 'cafe-loc-1',
        label: 'Westside',
        cityName: 'Atlanta',
        addressLine: '456 Sample Avenue NW',
        lat: 33.7868,
        lng: -84.416,
        href: `/${ATLANTA.slug}/restaurant/sample-and-co-westside`,
      },
      {
        id: 'cafe-loc-2',
        label: 'Decatur Square',
        cityName: 'Decatur',
        addressLine: '78 Placeholder Street',
        lat: 33.7748,
        lng: -84.2963,
        href: '/decatur-ga/restaurant/sample-and-co-decatur',
      },
    ],
    shop: {
      items: [
        {
          id: 'cafe-shop-1',
          kind: 'product',
          name: 'Ethiopia Guji, 12 oz',
          priceLabel: '$19',
          image: image('merch-beans-bag.webp', 'A bag of whole-bean coffee'),
          href: '/marketplace/products/example-ethiopia-guji',
        },
        {
          id: 'cafe-shop-2',
          kind: 'product',
          name: 'Diner mug',
          priceLabel: '$16',
          image: image('merch-mug.webp', 'Ceramic diner mug'),
          href: '/marketplace/products/example-diner-mug',
        },
        {
          id: 'cafe-shop-3',
          kind: 'product',
          name: 'Canvas tote',
          priceLabel: '$22',
          image: image('merch-tote.webp', 'Canvas tote bag'),
          href: '/marketplace/products/example-canvas-tote',
        },
        {
          id: 'cafe-shop-4',
          kind: 'product',
          name: 'Roastery tee',
          priceLabel: '$28',
          image: image('merch-tshirt.webp', 'Plain cotton t-shirt'),
          href: '/marketplace/products/example-roastery-tee',
        },
        {
          id: 'cafe-shop-5',
          kind: 'product',
          name: 'Dad cap',
          priceLabel: '$24',
          image: image('merch-cap.webp', 'Baseball cap'),
          href: '/marketplace/products/example-dad-cap',
        },
        {
          id: 'cafe-shop-6',
          kind: 'service',
          name: 'Coffee subscription',
          priceLabel: 'From $17/mo',
          image: image(
            'cafe-subscription.webp',
            'Kraft coffee bags packed upright in cardboard shipping boxes.'
          ),
          href: '/marketplace/services/example-coffee-subscription',
        },
      ],
      total: 14,
      shopAllHref: '/vendors/sample-and-co',
    },
    hiring: {
      roles: [
        hiringRole({
          id: 'example-job-barista',
          slug: 'example-barista',
          title: 'Barista',
          logoFile: 'logo-cafe.png',
          employmentType: 'part-time',
          workplaceType: 'on-site',
          salaryMin: 16,
          salaryMax: 20,
          salaryPeriod: 'hour',
          closesAt: futureIso(now, 21),
          tagline: 'Weekend mornings on the brew bar. Training provided.',
        }),
        hiringRole({
          id: 'example-job-shift-lead',
          slug: 'example-shift-lead',
          title: 'Shift lead',
          logoFile: 'logo-cafe.png',
          employmentType: 'full-time',
          workplaceType: 'on-site',
          salaryMin: 42000,
          salaryMax: 48000,
          salaryPeriod: 'year',
          closesAt: futureIso(now, 28),
          tagline: 'Open or close the café, run the floor, keep the room warm.',
        }),
      ],
      total: 2,
    },
    // Happening now (main, part F): soonest ending first, inside the Premium cap
    // of five and the 30-day window. The button links go through
    // /api/happening-now and the sample's link guard holds them.
    happeningNow: [
      {
        id: 'cafe-post-1',
        headline: 'Thanksgiving week hours',
        body: 'Closed Thursday for Thanksgiving; open at 8 on Friday. Pre-order pies for pickup by Tuesday.',
        imageUrl: null,
        buttonLabel: null,
        endsAt: futureIso(now, 13, 22),
      },
      {
        id: 'cafe-post-2',
        headline: 'Holiday blend is back',
        body: 'Cocoa, orange peel and a little spice. Twelve-ounce bags on the shelf and in the online shop while it lasts.',
        imageUrl: asset('cafe-holiday-blend.webp'),
        buttonLabel: 'Shop the blend',
        endsAt: futureIso(now, 21),
      },
      {
        id: 'cafe-post-3',
        headline: 'Patio open, heaters on',
        body: 'Eight more tables out back and the heaters are lit for the cold months. Dogs welcome.',
        imageUrl: asset('cafe-patio-heater.webp'),
        buttonLabel: 'Book a table',
        endsAt: futureIso(now, 27),
      },
    ],
    // Relative to `now`, so the sample never shows a stale holiday. Never today.
    hoursOverrides: [
      {
        date: futureDateKey(now, DAYS.staffHoliday),
        closed: true,
        open: null,
        close: null,
        label: 'Staff holiday',
      },
      ...thanksgivingOverrides(now),
      {
        date: futureDateKey(now, DAYS.nightMarket),
        closed: false,
        open: '07:00',
        close: '21:00',
        label: 'Open late for the night market',
      },
    ].sort((a, b) => a.date.localeCompare(b.date)),
    highlights: [
      {
        id: 'cafe-hl-1',
        kind: 'highlight',
        icon: 'coffee',
        title: 'Roasted on site',
        text: 'Beans from family farms, roasted every Tuesday and Friday. Ask what came out of the drum this week.',
      },
      {
        id: 'cafe-hl-2',
        kind: 'highlight',
        icon: 'leaf',
        title: 'Made from scratch',
        text: 'The brunch menu and the pastry case start at five in the morning, from flour, butter and whatever is in season.',
      },
      {
        id: 'cafe-hl-3',
        kind: 'highlight',
        icon: 'users',
        title: 'Room to work and to linger',
        text: 'Stay as long as you like. Drip refills are free before noon and the music stays low enough to think.',
      },
      {
        id: 'cafe-hl-4',
        kind: 'highlight',
        icon: 'dog',
        title: 'Dogs welcome on the patio',
        text: 'Water bowls out front and a jar of treats behind the counter.',
      },
    ],
    documents: [
      {
        id: 'cafe-doc-menu',
        label: 'Full menu (PDF)',
        href: 'https://example.com/sample-and-co/menu.pdf',
        sizeLabel: '1.2 MB',
      },
    ],
    credentials: [
      {
        id: 'cafe-cred-1',
        kind: 'award',
        title: 'Best neighbourhood café',
        issuer: 'Example City Weekly readers’ poll',
        year: 2025,
        href: null,
      },
      {
        id: 'cafe-cred-2',
        kind: 'award',
        title: 'Roaster of the year, Southeast',
        issuer: 'Example Coffee Guild',
        year: 2024,
        href: null,
      },
      {
        id: 'cafe-cred-3',
        kind: 'press',
        title: 'The biscuit worth crossing town for',
        issuer: 'Example Food Journal',
        year: 2025,
        href: 'https://example.com/press/the-biscuit',
      },
      {
        id: 'cafe-cred-4',
        kind: 'press',
        title: 'Twelve cafés doing right by their neighbourhoods',
        issuer: 'Example Magazine',
        year: 2024,
        href: 'https://example.com/press/twelve-cafes',
      },
    ],
  }
}
