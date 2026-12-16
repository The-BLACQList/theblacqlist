import { test, expect, type Page } from '@playwright/test'

// The first-visit site tour (ticket 280). It is closed by default everywhere
// and playwright.config.ts does not open it: it would open over every other
// spec's first page. To run this spec:
//
//   FEATURE_SITE_TOUR=true FEATURE_AI_ASSISTANT=true \
//   FEATURE_OWNER_RECEIPT_REVIEW=true pnpm exec playwright test e2e/site-tour.spec.ts
//
// Every test skips when the server says the tour is off. /api/cue is answered
// here, so no test calls Anthropic.

const ROOT = '#blq-site-tour'
const KEY = 'blq-site-tour-v1'
const QUESTION = 'Do you own a Black-owned business?'
const QUIT_NOTE = /You can take the tour again from the link at the bottom of the page/

const tour = (page: Page) => page.locator(ROOT)
const heading = (page: Page) => page.locator(`${ROOT} #blq-tour-title`)
const press = (page: Page, name: string) =>
  tour(page).getByRole('button', { name, exact: true }).click()
const memory = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), KEY)

/** A tour step is up: its card and, once the page has settled, the light. */
async function step(page: Page, title: string, count?: string | RegExp) {
  await expect(heading(page)).toHaveText(title, { timeout: 25_000 })
  if (count) await expect(page.locator('.blq-tour-count')).toHaveText(count)
  await expect(page.locator('.blq-tour-ring')).toHaveAttribute('d', /^M/, { timeout: 15_000 })
}

/** Nothing of the tour is left on the page. */
async function clean(page: Page) {
  await expect(page.locator('.blq-tour-scrim, .blq-tour-card, .blq-tour-full, .blq-tour-cover')).toHaveCount(0)
  await expect(page.locator('[inert]:not(.silo-intro)')).toHaveCount(0)
  await expect(page.locator('body[data-site-tour-on]')).toHaveCount(0)
  await expect(page.locator('html[data-site-tour-lock]')).toHaveCount(0)
}

async function answerCue(page: Page, after = 300) {
  await page.route('**/api/cue', async (route) => {
    await new Promise((done) => setTimeout(done, after))
    const card = (name: string, i: number) => ({
      id: `e2e-${i}`,
      name,
      href: '/example',
      categoryName: 'Food',
      cityLabel: 'Detroit, MI',
      rating: 4.8,
      reviewCount: 12,
      imageSrc: null,
    })
    const events = [
      { type: 'status', text: 'Searching' },
      { type: 'cards', cards: ['Motor City Catering', 'Sweet Corner Bakery'].map(card) },
      { type: 'done', text: 'Here are two places in Detroit for a party.' },
    ]
    await route
      .fulfill({
        status: 200,
        contentType: 'application/x-ndjson',
        body: events.map((event) => JSON.stringify(event)).join('\n') + '\n',
      })
      .catch(() => {})
  })
}

/**
 * Ticket 339: the lit part is on screen once the step settles. Its top is
 * below the top of the window and, when it fits, its bottom is above the
 * caption (a bar or sheet across the bottom) or the bottom of the window.
 */
async function lightInView(page: Page, title: string) {
  await page.waitForTimeout(900)
  const at = await page.evaluate(() => {
    const ring = document.querySelector<SVGGraphicsElement>('.blq-tour-ring')
    const card = document.querySelector('.blq-tour-card')
    if (!ring || !card) return { missing: true, title: document.querySelector('#blq-tour-title')?.textContent }
    const r = ring.getBBox()
    const c = card.getBoundingClientRect()
    const across = c.left <= 1 && c.right >= window.innerWidth - 1
    return { top: r.y, bottom: r.y + r.height, limit: across ? c.top : window.innerHeight }
  })
  expect(at, `${title}: ring and card`).not.toHaveProperty('missing')
  const { top, bottom, limit } = at as { top: number; bottom: number; limit: number }
  // The ring's line is drawn 3px outside the lit box.
  expect(top, `${title}: top of the light`).toBeGreaterThanOrEqual(-4)
  expect(top, `${title}: top of the light`).toBeLessThan(limit)
  if (bottom - top < limit) expect(bottom, `${title}: bottom of the light`).toBeLessThanOrEqual(limit + 4)
}

/**
 * Next, then the next step's card. The old card eases out first (ticket 339),
 * so wait for the heading to change before reading it; a chapter card on the
 * way has no step card and moves on by itself.
 */
async function next(page: Page) {
  const before = (await heading(page).textContent()) ?? ''
  await press(page, 'Next')
  await expect(heading(page)).not.toHaveText(before, { timeout: 25_000 })
  await expect(page.locator(`${ROOT} .blq-tour-card`)).toBeVisible({ timeout: 25_000 })
  return (await heading(page).textContent()) ?? ''
}

/** One animation frame of the tour, as the visitor sees it (ticket 340). */
interface Frame {
  y: number
  title: string | null
  card: number | null
  full: boolean
  cover: number | null
  scrim: boolean
  open: boolean
  ring: boolean
}

/** Logs every frame from the next page load on; a new page starts a new log. */
async function recordFrames(page: Page) {
  await page.addInitScript(() => {
    const frames: unknown[] = []
    ;(window as unknown as { __frames: unknown[] }).__frames = frames
    const opacity = (el: Element | null) => (el ? Number(getComputedStyle(el).opacity) : null)
    const tick = () => {
      if (document.querySelector('#blq-site-tour')) {
        const scrim = document.querySelector('.blq-tour-scrim')
        frames.push({
          y: Math.round(window.scrollY),
          title: document.querySelector('#blq-tour-title')?.textContent ?? null,
          card: opacity(document.querySelector('.blq-tour-card')),
          full: !!document.querySelector('.blq-tour-full'),
          cover: opacity(document.querySelector('.blq-tour-cover')),
          scrim: !!scrim,
          open: !!scrim?.classList.contains('is-open'),
          ring: /^M/.test(document.querySelector('.blq-tour-ring')?.getAttribute('d') ?? ''),
        })
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}
const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames.splice(0))

/** The owner path up to Start Free; The Collective is passed by when the map is thin. */
async function toStartFree(page: Page) {
  await toQuestion(page, '/for-business')
  await press(page, 'Yes, I Own One')
  await step(page, 'Search Your Business Name')
  for (let i = 0; i < 3 && (await heading(page).textContent()) !== 'Start Free'; i++) await next(page)
}

/** One frame of the opening and the question (353). */
interface IntroFrame {
  title: string | null
  /** How much of the page the intro hides, 0 to 1. */
  dark: number
  /** What shows of the title's words, 0 to 1. */
  words: number
  mark: { x: number; y: number; seen: number } | null
}

/** Logs every frame of the opening and the question from the next page load on. */
async function recordIntro(page: Page) {
  await page.addInitScript(() => {
    const frames: unknown[] = []
    ;(window as unknown as { __intro: unknown[] }).__intro = frames
    const seen = (el: Element) => {
      let o = 1
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
        o *= Number(getComputedStyle(e).opacity)
      }
      return o
    }
    // A layer hides its share of the page: its background's alpha times its opacity.
    const hides = (el: Element | null) => {
      if (!el) return 0
      const style = getComputedStyle(el)
      const parts = style.backgroundColor.match(/[\d.]+/g) ?? []
      const alpha = style.backgroundImage !== 'none' ? 1 : parts.length === 4 ? Number(parts[3]) : parts.length === 3 ? 1 : 0
      return alpha * Number(style.opacity)
    }
    const tick = () => {
      const full = document.querySelector('#blq-site-tour .blq-tour-full')
      if (full) {
        const layers = [full, full.querySelector('.blq-tour-intro-glass'), full.querySelector('.blq-tour-intro-dark')]
        const through = layers.reduce((left, el) => left * (1 - hides(el)), 1)
        // The layers sit inside the screen, so its own fade-in scales them.
        const shell = layers[1] ? Number(getComputedStyle(full).opacity) : 1
        const title = document.querySelector('#blq-tour-title')
        const mark = full.querySelector('.blq-tour-mark')
        const box = mark?.getBoundingClientRect()
        frames.push({
          title: title?.textContent ?? null,
          dark: (1 - through) * shell,
          words: title ? seen(title) : 0,
          mark: mark && box ? { x: box.x, y: box.y, seen: seen(mark) } : null,
        })
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}
const introFrames = (page: Page) =>
  page.evaluate(() => (window as unknown as { __intro: IntroFrame[] }).__intro.splice(0))

// The home page shows only the small prompt (372); ?tour=home opens the
// same welcome the menu and footer links open.
async function toQuestion(page: Page, path = '/?tour=home') {
  await page.goto(path)
  await expect(heading(page)).toHaveText(QUESTION, { timeout: 25_000 })
}

async function toCue(page: Page) {
  await toQuestion(page)
  await press(page, 'No, I’m Here to Find One')
  await step(page, 'Ask Cue')
}

test.describe('Site tour', () => {
  test.beforeEach(async ({ request }) => {
    const html = await (await request.get('/')).text()
    test.skip(!html.includes('SiteTourLauncher'), 'The site tour is off on this server')
  })

  test('a first visit to the home page gets the small prompt, not the welcome (372)', async ({ page }) => {
    await page.goto('/')
    const prompt = page.locator('.blq-tour-prompt')
    await expect(prompt).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('[inert]')).toHaveCount(0)
    await expect(page.locator(ROOT).getByRole('dialog')).toHaveCount(0)
  })

  test('the home link opens the welcome and asks the question', async ({ page }) => {
    await page.goto('/?tour=home')
    await expect(heading(page)).toHaveText('Welcome to The BLACQList', { timeout: 25_000 })
    await expect(heading(page)).toHaveText(QUESTION)
    await expect(page.locator(ROOT).getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
    expect((await memory(page)).seenAt).toBeTruthy()
  })

  test('owner path: every step, then Claim Your Page', async ({ page }) => {
    test.setTimeout(180_000)
    await toQuestion(page, '/for-business')
    await press(page, 'Yes, I Own One')
    await expect(heading(page)).toHaveText('Your Page May Already Be Here')
    await step(page, 'Search Your Business Name', 'Step 1 of 4')
    await expect(page).toHaveURL(/\/search/)
    await press(page, 'Next')
    await step(page, 'Add Your Business', 'Step 2 of 4')
    await expect(page).toHaveURL(/\/for-business/)
    await press(page, 'Next')
    await step(page, 'The Collective · Beta', 'Step 3 of 4')
    await expect(page).toHaveURL(/\/flow-map\?view=live/)
    await press(page, 'Next')
    await step(page, 'Start Free', 'Step 4 of 4')
    await press(page, 'Next')
    await step(page, 'Ready When You Are')
    await expect(tour(page).getByRole('button', { name: 'Add Your Business' })).toBeVisible()
    expect((await memory(page)).completedAt).toBeTruthy()
    await press(page, 'Claim Your Page')
    // Signed out: sign in first, then the claim page (founder, 2026-11-24).
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fclaim/, { timeout: 30_000 })
    await clean(page)
  })

  test('shopper path on a phone, with one Cue answer', async ({ browser, baseURL }) => {
    test.setTimeout(180_000)
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
    const page = await context.newPage()
    await answerCue(page, 1500)
    await toCue(page)
    await press(page, 'Try an Example')
    await expect(heading(page)).toHaveText('Cue Is Looking')
    await step(page, 'Cue’s Answer')
    await expect(page.getByText('Motor City Catering')).toBeVisible()
    await press(page, 'Next')
    await step(page, 'Explore the Map')
    await expect(page).toHaveURL(/\/map/)
    for (let i = 0; i < 4; i++) {
      const title = await next(page)
      if (title === 'Welcome to The BLACQList') break
      await step(page, title)
    }
    await step(page, 'Welcome to The BLACQList')
    // The lit bar stays above the sheet.
    const bar = await page.locator('[data-site-tour="cue-field"]').boundingBox()
    const sheet = await page.locator('.blq-tour-card').boundingBox()
    expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBeLessThanOrEqual(sheet?.y ?? 0)
    await press(page, 'Start Exploring')
    await clean(page)
    await context.close()
  })

  for (const [size, viewport] of [
    ['a laptop', { width: 1280, height: 800 }],
    ['a phone', { width: 390, height: 844 }],
    ['a short laptop', { width: 1366, height: 620 }],
    ['a small phone', { width: 375, height: 667 }],
  ] as const) {
    test(`every lit step is in view on ${size}, both paths (339)`, async ({ browser, baseURL }) => {
      test.setTimeout(240_000)
      const phone = viewport.width < 600
      const context = await browser.newContext({ baseURL, viewport, hasTouch: phone, isMobile: phone })
      const page = await context.newPage()
      await answerCue(page)
      await toQuestion(page, '/for-business')
      await press(page, 'Yes, I Own One')
      for (const title of ['Search Your Business Name', 'Add Your Business', 'The Collective · Beta', 'Start Free']) {
        await step(page, title)
        await lightInView(page, title)
        await press(page, 'Next')
      }
      await step(page, 'Ready When You Are')
      await lightInView(page, 'Ready When You Are')
      await context.clearCookies()
      await page.evaluate(() => localStorage.clear())
      await toCue(page)
      await press(page, 'Try an Example')
      await step(page, 'Cue’s Answer')
      await lightInView(page, 'Cue’s Answer')
      for (let i = 0; i < 6; i++) {
        const title = await next(page)
        await step(page, title)
        await lightInView(page, title)
        if (title === 'Welcome to The BLACQList') break
      }
      await context.close()
    })
  }

  test('a page that shifts under a lit step brings the light back into view (339)', async ({ page }) => {
    await toQuestion(page, '/for-business')
    await press(page, 'Yes, I Own One')
    await step(page, 'Search Your Business Name')
    await next(page)
    await step(page, 'Add Your Business')
    await lightInView(page, 'Add Your Business')
    // A late photo, say: everything below it moves down a screen.
    await page.evaluate(() => {
      const late = document.createElement('div')
      late.style.height = `${window.innerHeight}px`
      document.querySelector('main')?.prepend(late)
    })
    await page.waitForTimeout(1500)
    await lightInView(page, 'Add Your Business, after the shift')
  })

  test('once the visitor scrolls, the step leaves the page where they put it (339)', async ({ page }) => {
    await toQuestion(page, '/for-business')
    await press(page, 'Yes, I Own One')
    await step(page, 'Search Your Business Name')
    await next(page)
    await step(page, 'Add Your Business')
    await page.waitForTimeout(900)
    const before = await page.evaluate(() => window.scrollY)
    await page.mouse.move(640, 200)
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(300)
    const after = await page.evaluate(() => window.scrollY)
    expect(after - before).toBeGreaterThan(100)
    await page.waitForTimeout(1500)
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - after)).toBeLessThan(4)
  })

  test('on one page the card stays and the light travels to the next step (340)', async ({ page }) => {
    test.setTimeout(180_000)
    await recordFrames(page)
    await toStartFree(page)
    await step(page, 'Start Free')
    await page.waitForTimeout(900)
    await frames(page)
    await press(page, 'Next')
    await step(page, 'Ready When You Are')
    await page.waitForTimeout(1200)
    const log = await frames(page)
    expect(log.length, 'frames recorded').toBeGreaterThan(20)
    log.forEach((frame, i) => {
      const at = `frame ${i} (${frame.title})`
      // No gap: the card never leaves, the dark never lifts, the light never drops.
      expect(frame.card, `${at}: card`).toBeGreaterThanOrEqual(0.99)
      expect(frame.full, `${at}: no full card`).toBe(false)
      expect(frame.cover ?? 0, `${at}: no cover`).toBeLessThanOrEqual(0.01)
      expect(frame.scrim && frame.open, `${at}: scrim open`).toBe(true)
      expect(frame.ring, `${at}: ring`).toBe(true)
    })
  })

  test('off a chapter card and across pages, the page is placed in the dark, never scrolled in view (340)', async ({ page }) => {
    test.setTimeout(180_000)
    await recordFrames(page)
    await toStartFree(page)
    // Keep It Current, the chapter card before Start Free.
    await step(page, 'Start Free')
    await page.waitForTimeout(1200)
    const log = await frames(page)
    const chapter = log.findIndex((frame) => frame.full && frame.title === 'Keep It Current')
    expect(chapter, 'the chapter card was recorded').toBeGreaterThanOrEqual(0)
    let settled: number | null = null
    log.slice(chapter).forEach((frame, i) => {
      const at = `frame ${chapter + i} (${frame.title})`
      // Never a bright frame: the chapter card, the cover or the scrim is always up.
      expect(frame.full || frame.scrim || (frame.cover ?? 0) >= 0.99, `${at}: dark`).toBe(true)
      // While any of the page shows, it doesn't move: it is placed in the dark.
      const showing = !frame.full && (frame.cover === null || frame.cover < 0.99)
      if (!showing) {
        settled = null
        return
      }
      settled ??= frame.y
      expect(Math.abs(frame.y - settled), `${at}: scroll while visible`).toBeLessThanOrEqual(2)
    })
    expect(settled, 'the page came into view').not.toBeNull()
  })

  test('opening to question: the dark never lifts, the words ease and the mark glides (353)', async ({ page }) => {
    await recordIntro(page)
    await toQuestion(page)
    await page.waitForTimeout(1000)
    const log = await introFrames(page)
    const up = log.findIndex((frame) => frame.dark >= 0.99)
    const asked = log.findIndex((frame) => frame.title === QUESTION)
    expect(up, 'the opening came up').toBeGreaterThanOrEqual(0)
    expect(asked, 'the question came').toBeGreaterThan(up)
    log.slice(up).forEach((frame, i) => {
      // The question's own glass (88%) is the least the page is ever hidden.
      expect(frame.dark, `frame ${up + i} (${frame.title}): dark`).toBeGreaterThanOrEqual(0.87)
    })
    // Once the mark has risen on the opening, it never goes, through the turn and after.
    const risen = log.findIndex((frame) => (frame.mark?.seen ?? 0) >= 0.99)
    expect(risen, 'the mark rose before the question').toBeGreaterThanOrEqual(0)
    expect(risen).toBeLessThan(asked)
    const span = log.slice(risen)
    span.forEach((frame, i) => {
      expect(frame.mark?.seen ?? 0, `frame ${risen + i} (${frame.title}): mark`).toBeGreaterThanOrEqual(0.99)
    })
    // The opening's words have eased out before the question takes over.
    expect(log[asked - 1]?.words, 'opening words before the question').toBeLessThanOrEqual(0.05)
    // The mark glides: a real move, in steps, never a jump.
    const marks = span.map((frame) => frame.mark ?? { x: NaN, y: NaN })
    const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(b.x - a.x, b.y - a.y)
    const steps = marks.slice(1).map((mark, i) => gap(marks[i] ?? mark, mark))
    expect(gap(marks.at(0) ?? { x: NaN, y: NaN }, marks.at(-1) ?? { x: NaN, y: NaN }), 'the mark moved').toBeGreaterThan(20)
    expect(Math.max(...steps), 'largest move in one frame').toBeLessThanOrEqual(30)
    await expect(page.locator(`${ROOT} .blq-tour-answer`)).toHaveCount(2)
  })

  test('Back to the question never shows the page bare (353)', async ({ page }) => {
    await recordIntro(page)
    await toCue(page)
    await introFrames(page)
    await press(page, 'Back')
    await expect(heading(page)).toHaveText(QUESTION)
    await page.waitForTimeout(600)
    const log = await introFrames(page)
    expect(log.length, 'frames recorded').toBeGreaterThan(10)
    log.forEach((frame, i) => {
      // The step's dim is up until the question's glass is, with nothing between.
      expect(frame.dark, `frame ${i} (${frame.title}): dark`).toBeGreaterThanOrEqual(0.87)
    })
  })

  test('End Tour says how to take it again, and a reload stays quiet', async ({ page }) => {
    await toQuestion(page, '/for-business')
    await press(page, 'Yes, I Own One')
    await step(page, 'Search Your Business Name')
    await tour(page).locator('.is-end-tour').click()
    await expect(page.getByText(QUIT_NOTE)).toBeVisible()
    await clean(page)
    await page.reload()
    await page.waitForTimeout(3000)
    await expect(tour(page)).toHaveCount(0)
  })

  test('Not Now ends it for good', async ({ page }) => {
    await toQuestion(page)
    await press(page, 'Not Now')
    await expect(page.getByText(QUIT_NOTE)).toBeVisible()
    await clean(page)
    await page.goto('/for-business')
    await page.waitForTimeout(3000)
    await expect(tour(page)).toHaveCount(0)
  })

  test('the footer link takes it again, from the question', async ({ page }) => {
    await toQuestion(page)
    await press(page, 'Not Now')
    await page.getByRole('contentinfo').getByRole('button', { name: 'Take the Tour' }).click()
    await expect(heading(page)).toHaveText(QUESTION, { timeout: 25_000 })
  })

  test('the footer link goes 30 days after the first visit', async ({ page }) => {
    const old = new Date(Date.now() - 31 * 86_400_000).toISOString()
    await page.addInitScript(
      ([key, at]) => localStorage.setItem(key!, JSON.stringify({ seenAt: at, endedAt: at })),
      [KEY, old]
    )
    await page.goto('/')
    await page.waitForTimeout(2000)
    await expect(page.getByRole('button', { name: 'Take the Tour' })).toHaveCount(0)
  })

  for (const when of ['opening', 'question', 'chapter', 'step', 'crossing'] as const) {
    test(`Esc ends it during the ${when}`, async ({ page }) => {
      await page.goto('/for-business')
      await expect(heading(page)).toHaveText('Welcome to The BLACQList', { timeout: 25_000 })
      if (when !== 'opening') await expect(heading(page)).toHaveText(QUESTION)
      if (when === 'chapter' || when === 'step' || when === 'crossing') {
        await press(page, 'Yes, I Own One')
        await expect(heading(page)).toHaveText('Your Page May Already Be Here')
      }
      if (when === 'step' || when === 'crossing') await step(page, 'Search Your Business Name')
      if (when === 'crossing') {
        await press(page, 'Next')
        await page.waitForTimeout(120)
      }
      await page.keyboard.press('Escape')
      await expect(page.getByText(QUIT_NOTE)).toBeVisible()
      await clean(page)
      expect((await memory(page)).endedAt).toBeTruthy()
    })
  }

  test('a reload picks up at the same step', async ({ page }) => {
    await toQuestion(page, '/for-business')
    await press(page, 'Yes, I Own One')
    await step(page, 'Search Your Business Name')
    await press(page, 'Next')
    await step(page, 'Add Your Business')
    await page.reload()
    await step(page, 'Add Your Business', 'Step 2 of 4')
  })

  test('too little map: the tour goes past the map step, both ways (DR-023)', async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 664 } })
    const page = await context.newPage()
    // No answer, so each Try an Example goes straight on.
    await page.route('**/api/cue', (route) => route.fulfill({ status: 503, body: '{}' }))
    await toCue(page)
    await page.setViewportSize({ width: 844, height: 390 })
    await press(page, 'Try an Example')
    await step(page, 'Read The BLACQLight', /^Step 4 of/)
    await expect(page).toHaveURL(/\/blacqlight/)
    await press(page, 'Back')
    await step(page, 'Ask Cue', /^Step 1 of/)
    // Upright again, it is back; turning while it is up keeps it, without a light.
    await page.setViewportSize({ width: 390, height: 664 })
    await press(page, 'Try an Example')
    await expect(page).toHaveURL(/\/map/, { timeout: 25_000 })
    const ring = page.locator('.blq-tour-ring')
    await expect(ring).toHaveAttribute('d', /^M/, { timeout: 15_000 })
    // Only the map is lit: the search row and chips stay dimmed and off (DR-006).
    const chips = page.locator('[data-map-chips]')
    const chipsBottom = await chips.evaluate((el) => el.getBoundingClientRect().bottom)
    const lightTop = await page
      .locator('.blq-tour-shade')
      .evaluate((el) => Number(el.getAttribute('d')?.match(/ZM[\d.]+ ([\d.]+)/)?.[1]))
    expect(lightTop).toBeGreaterThanOrEqual(chipsBottom)
    await expect(page.locator('[data-map-phonebar]')).toHaveAttribute('inert', '')
    await expect(page.locator('[data-tour="map"]')).not.toHaveAttribute('inert', '')
    // Turned, the light starts below the band (ticket 348: the map's top bar
    // is in flow, search and tabs on one row); smaller still, there is none.
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(ring).toHaveAttribute('d', /^M/)
    await expect
      .poll(async () => {
        const top = Number((await ring.getAttribute('d'))?.match(/^M[-\d.]+ ([\d.]+)/)?.[1])
        const bandBottom = await chips.evaluate((el) => el.getBoundingClientRect().bottom)
        return top >= bandBottom - 4
      })
      .toBe(true)
    await page.setViewportSize({ width: 390, height: 664 })
    await expect(ring).toHaveAttribute('d', /^M/)
    for (const size of [{ width: 667, height: 375 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(size)
      await expect(ring).not.toHaveAttribute('d', /^M/)
    }
    await expect(page).toHaveURL(/\/map/)
    await expect(tour(page).getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
    await context.close()
  })

  test('Back from the first step returns to the question', async ({ page }) => {
    await toQuestion(page, '/for-business')
    await press(page, 'Yes, I Own One')
    await step(page, 'Search Your Business Name')
    await press(page, 'Back')
    await expect(heading(page)).toHaveText(QUESTION)
  })

  test('a first visit deeper in the site gets the small prompt, once', async ({ page }) => {
    await page.goto('/blacqlight')
    const prompt = page.locator('.blq-tour-prompt')
    await expect(prompt).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('[inert]')).toHaveCount(0)
    await prompt.getByRole('button', { name: 'Close' }).click()
    await expect(prompt).toHaveCount(0)
    await page.goto('/')
    await page.waitForTimeout(3000)
    await expect(tour(page)).toHaveCount(0)
  })

  test('the prompt opens the tour', async ({ page }) => {
    await page.goto('/blacqlight')
    await page.locator('.blq-tour-prompt').getByRole('button', { name: 'Take the Tour' }).click()
    await expect(heading(page)).toHaveText(QUESTION, { timeout: 25_000 })
  })

  test('stays off sign-in, account and admin pages', async ({ page }) => {
    for (const path of ['/sign-in', '/account', '/admin']) {
      await page.goto(path)
      await page.waitForTimeout(2500)
      await expect(tour(page)).toHaveCount(0)
    }
  })

  test('reduced motion: every card still comes up', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await toQuestion(page, '/for-business')
    await press(page, 'Yes, I Own One')
    await step(page, 'Search Your Business Name')
    const moving = await page.evaluate(
      (root) =>
        document
          .querySelector(root)!
          .getAnimations({ subtree: true })
          .filter((one) => one.playState === 'running').length,
      ROOT
    )
    expect(moving).toBe(0)
    await context.close()
  })

  test('only the step’s own parts can be used', async ({ page }) => {
    await answerCue(page)
    await toCue(page)
    await expect(page.locator('#ai-guide-input')).toBeEditable()
    const inert = await page
      .getByRole('contentinfo')
      .evaluate((el) => el.closest('[inert]') !== null)
    expect(inert).toBe(true)
  })

  test('the visitor’s own words work too, and the bar keeps its Enter key', async ({ page }) => {
    await answerCue(page)
    await toCue(page)
    await page.locator('#ai-guide-input').fill('a baker')
    await page.keyboard.press('Enter')
    await step(page, 'Cue’s Answer')
    await expect(page).toHaveURL(/\/$/)
  })

  test('Stop keeps the tour on step 1 with Next', async ({ page }) => {
    await answerCue(page, 20_000)
    await toCue(page)
    await press(page, 'Try an Example')
    await expect(heading(page)).toHaveText('Cue Is Looking')
    await page.locator('[data-site-tour="cue-answer"]').getByRole('button', { name: /Stop/ }).click()
    await expect(heading(page)).toHaveText('Ask Cue')
    await press(page, 'Next')
    await step(page, 'Explore the Map')
  })

  test('after 12 seconds without an answer it moves on', async ({ page }) => {
    await answerCue(page, 60_000)
    await toCue(page)
    await press(page, 'Try an Example')
    await expect(heading(page)).toHaveText('Cue Is Looking')
    await expect(heading(page)).toHaveText('Explore the Map', { timeout: 40_000 })
  })

  test('a Cue error moves on and never leaves for /search', async ({ page }) => {
    await page.route('**/api/cue', (route) => route.fulfill({ status: 503, body: '{}' }))
    await toCue(page)
    await press(page, 'Try an Example')
    await step(page, 'Explore the Map')
    await expect(page).toHaveURL(/\/map/)
  })

  test('opening a business ends the tour, and the note shows there', async ({ page }) => {
    await answerCue(page)
    await toCue(page)
    await press(page, 'Try an Example')
    await step(page, 'Cue’s Answer')
    await page.getByText('Motor City Catering').click()
    await expect(page).toHaveURL(/\/example/, { timeout: 30_000 })
    await expect(page.getByText(QUIT_NOTE)).toBeVisible()
    await clean(page)
  })

  test('a slow page still gets the note', async ({ page }) => {
    await answerCue(page)
    await toCue(page)
    await press(page, 'Try an Example')
    await step(page, 'Cue’s Answer')
    await page.route(/\/example/, async (route) => {
      await new Promise((r) => setTimeout(r, 3000))
      await route.continue()
    })
    await page.getByText('Motor City Catering').click()
    // Shown while the page is still on its way…
    await expect(page.getByText(QUIT_NOTE)).toBeVisible()
    // …and still there once it arrives.
    await expect(page).toHaveURL(/\/example/, { timeout: 30_000 })
    await page.waitForTimeout(500)
    await expect(page.getByText(QUIT_NOTE)).toBeVisible()
    await clean(page)
  })
})
