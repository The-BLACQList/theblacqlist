// The site tour's timings (Look A). No single move is longer than 700 ms, and
// with reduced motion on every move is an instant cut.

export const MOTION = {
  fast: 120,
  base: 200,
  slow: 320,
  /** A scroll's shortest and longest glide; the distance picks between them. */
  scrollMin: 360,
  scrollMax: 700,
  /** A caption easing out before the next step comes in. */
  out: 180,
  /** Same page: the card's words ease out (110 ms in CSS, inside this) before the next step's come in (340). */
  swap: 140,
  /** The opening title card, before the question; held longer to read (354, was 1600). */
  opening: 2400,
  /** Opening to question: the dark fades off the question's glass and the mark glides to its place (353). */
  introTurn: 420,
  /** A chapter card; reduced motion keeps the hold. Held longer to read (354, was 1000). */
  chapter: 1600,
  /** The longest a page crossing stays dark. */
  cross: 700,
  /** The longest the cover holds a slow new page while its part loads (340). */
  coverHold: 2000,
  /** The Collective: after its own opening, and the cap on waiting for it. */
  collectiveSettle: 200,
  collectiveCap: 8000,
  /** Cue's answer. */
  wait: 12_000,
} as const

/** Keys that scroll the page: pressing one hands the scroll to the visitor. */
export const SCROLL_KEYS: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
])

/** Slow to leave, slow to land: the camera's glide between steps. */
export function easeInOut(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/** A short hop is quick; a long one takes its time, never past 700 ms. */
export function glideMs(distance: number): number {
  return Math.round(Math.min(MOTION.scrollMax, MOTION.scrollMin + Math.abs(distance) * 0.35))
}

/** The furthest the window can scroll, and `top` held inside it. */
export function scrollLimit(top: number): number {
  const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  return Math.min(Math.max(0, top), max)
}

/**
 * Scroll the window in one eased move. Returns a way to stop it. A wheel,
 * touch or key from the visitor hands the scroll back to them at once.
 */
export function glideTo(top: number, reduce: boolean, done: () => void): () => void {
  const from = window.scrollY
  const to = scrollLimit(top)
  if (reduce || Math.abs(to - from) < 2) {
    window.scrollTo(0, to)
    done()
    return () => {}
  }
  const ms = glideMs(to - from)
  const start = performance.now()
  let frame = 0
  const quit = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('wheel', yieldToVisitor)
    window.removeEventListener('touchstart', yieldToVisitor)
    window.removeEventListener('keydown', yieldToVisitor)
  }
  function yieldToVisitor(event: Event) {
    if (event instanceof KeyboardEvent && !SCROLL_KEYS.has(event.key)) return
    quit()
    done()
  }
  window.addEventListener('wheel', yieldToVisitor, { passive: true })
  window.addEventListener('touchstart', yieldToVisitor, { passive: true })
  window.addEventListener('keydown', yieldToVisitor)
  frame = requestAnimationFrame(function tick(now) {
    const t = Math.min(1, (now - start) / ms)
    window.scrollTo(0, from + (to - from) * easeInOut(t))
    if (t < 1) frame = requestAnimationFrame(tick)
    else {
      quit()
      done()
    }
  })
  return quit
}
