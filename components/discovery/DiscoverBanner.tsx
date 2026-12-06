// The photographic banner that headed /discover is gone (ticket 323): the
// Quick Bar page opens on a one-line title so the first results show on a
// phone's first screen. The frames stay, because the home avenue tiles use
// them (bannerPhotoFor), and the titles head the page as one line
// (discoverTitle).

interface BannerContent {
  title: string
  line: string
  shot: string
  tone: string
  /**
   * The commissioned frame for this avenue. Absent means the `tone` gradient is
   * the finished ground, a first-class outcome rather than a hole.
   */
  photo?: string
  /**
   * Never crop the photograph's sides. Below `md` the frame sits at the top at
   * its own 3:2 shape, so the full width always shows and the ground continues
   * under it where the title sits; from `md` up the box is wider than 3:2
   * anyway, so the usual cover fill already shows the full width.
   */
  fullWidth?: boolean
}

const P = '/images/editorial/categories'

// One banner per avenue plus the default Discover banner. The `shot` note is
// the brief each frame was made against; keep it even now that the frames
// exist, because it is the standard a replacement has to meet.
//
// ⚠ The frames are grounds, not evidence. A banner heads a *bin*, so it names
// a category and never a business — which is what keeps this file's own rule
// ("never stock passed off as real businesses") satisfied. That is also why
// every one is `alt=""`: nothing in the picture is a fact a reader needs, and
// the `<h1>` beneath already says what the bin is. Do not caption these, do not
// attribute them to a listing, and do not reuse one on a listing page.
//
// The `tone` gradients stay. They are the ground the type was set against, and
// they still paint while the photograph decodes. `default` ran on its gradient
// alone until 2026-09-25, when the founder supplied its frame (a shop owner at
// the counter); the "street scene" brief was the one that could not be shot
// without picking a city, so the frame answers it with a shop instead.
// On 2026-10-07 that frame moved to a citrus grower, because the shop-counter
// look now belongs to the Brick & Mortar banner and the old frame was an
// AI-made twin of it. A grower still answers the brief without naming a city.
const BANNERS: Record<string, BannerContent> = {
  business: {
    title: 'Brick & Mortar',
    line: 'Shops and storefronts keeping the block alive.',
    shot: 'storefront at golden hour, owner in the doorway',
    tone: 'linear-gradient(135deg, #4a3423 0%, #7a5535 48%, #33251a 100%)',
    // A real counter hand-off, 2400px wide. The old frame was AI-made and
    // 1600px, which read soft at this 3:1 crop on 2x screens (2026-10-07).
    photo: '/images/editorial/counter-handoff.webp',
  },
  restaurant: {
    title: 'Restaurants',
    line: 'Plates, pop-ups, and the tables that gather us.',
    shot: 'kitchen pass in motion, warm light',
    tone: 'linear-gradient(140deg, #5c3420 0%, #8a5a35 50%, #3a2314 100%)',
    photo: `${P}/restaurants.webp`,
  },
  service_provider: {
    title: 'Products & Services',
    line: 'Book the appointment. Order the piece. Support the craft.',
    shot: 'maker’s hands at work, close frame',
    tone: 'linear-gradient(150deg, #5c4028 0%, #8a6a3f 52%, #2e2317 100%)',
    photo: `${P}/products-and-services.webp`,
  },
  vendor: {
    title: 'Products & Services',
    line: 'Book the appointment. Order the piece. Support the craft.',
    shot: 'market stall, goods forward',
    tone: 'linear-gradient(150deg, #5c4028 0%, #8a6a3f 52%, #2e2317 100%)',
    // Deliberately the same frame as `service_provider`. The two keys already
    // share a title and a line — two different pictures under one bin name
    // would read as two different bins.
    photo: `${P}/products-and-services.webp`,
  },
  professional: {
    title: 'Professionals',
    line: 'Counsel, care, and expertise from people who look out for you.',
    shot: 'consultation across the table, window light',
    tone: 'linear-gradient(125deg, #39292b 0%, #6e4a50 55%, #221619 100%)',
    photo: `${P}/professionals.webp`,
  },
  creative: {
    title: 'Creatives',
    line: 'Commission the work. Collect the culture.',
    shot: 'studio session, strobe + window mix',
    tone: 'linear-gradient(160deg, #2e2c3a 0%, #5a4a63 55%, #1d1a24 100%)',
    photo: `${P}/creatives.webp`,
  },
  // No frame yet: the founder picks one from the kept library in ticket 135.
  // Until then the tone gradient is the finished ground.
  creator: {
    title: 'Creators',
    line: 'Voices worth following, and the partners brands are looking for.',
    shot: 'creator mid-take, phone on a tripod, ring light',
    tone: 'linear-gradient(155deg, #3a2a1c 0%, #6b4a2e 55%, #1f160e 100%)',
  },
  event: {
    title: 'Events',
    line: 'Pull up. The culture is live.',
    shot: 'crowd at dusk, stage glow',
    tone: 'linear-gradient(140deg, #23392e 0%, #3f6b52 55%, #14231b 100%)',
    photo: `${P}/events.webp`,
  },
  job: {
    title: 'Jobs',
    line: 'Work that builds something. Roles open right now.',
    shot: 'team mid-shift, hands and faces at work',
    tone: 'linear-gradient(145deg, #1f2b3a 0%, #3d5570 55%, #141c26 100%)',
    photo: `${P}/jobs.webp`,
  },
  default: {
    title: 'Discover',
    line: 'Every kind of Black-owned enterprise, one living index.',
    shot: 'street scene: shops, people, motion',
    tone: 'linear-gradient(130deg, #241c12 0%, #4a3a24 55%, #17110a 100%)',
    photo: '/images/editorial/farmer-and-cattle.webp',
    // Founder, 2026-09-25: the whole width of this frame shows, edge to edge.
    fullWidth: true,
  },
}

/**
 * The frame that heads a bin on /discover, for surfaces that link into that
 * bin. The home avenue tiles use it so the picture on the tile is the picture
 * the click lands on. Undefined when the bin has no frame yet.
 */
export function bannerPhotoFor(type: string): string | undefined {
  return BANNERS[type]?.photo
}

/**
 * The one-line title on /discover (ticket 323): the bin's name for a door or a
 * tab ("Professionals", "Creators", "Events"), else "Discover".
 */
export function discoverTitle(type: string | null | undefined): string {
  return (type && BANNERS[type]?.title) || BANNERS.default!.title
}
