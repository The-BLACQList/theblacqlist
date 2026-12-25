import type { Clear } from '@/lib/spend/silo-frame'

/** The phone stage's breakpoints, the same ones silo.css uses. */
export const isPhoneStage = (vw: number, vh: number) => vw < 760 || vh <= 500

/** The part of the canvas no bar, rail or card covers (ticket 497). */
export function clearArea(canvas: HTMLElement): Clear {
  const c = canvas.getBoundingClientRect()
  const stage = canvas.closest('.silo')
  const rect = (sel: string) => stage?.querySelector(sel)?.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const card = rect('.ctx')
  let top = 0
  let bottom = vh
  let left = 0
  let right = vw
  if (isPhoneStage(vw, vh)) {
    const hud = rect('.hud')
    const rail = rect('.gauge ol')
    if (hud && hud.height < vh * 0.5) top = hud.bottom
    if (card && card.height > 0 && card.width > vw * 0.6 && card.top > vh * 0.3) bottom = card.top
    if (rail && rail.width > 0) {
      if (rail.left > vw * 0.5) right = rail.left
      else left = rail.right
    }
  } else {
    left = 230
    if (card && card.width > 0) right = card.left
    top = 90
    bottom = vh - 60
  }
  return {
    cx: (left + right) / 2 - c.left,
    cy: (top + bottom) / 2 - c.top,
    w: Math.max(80, right - left),
    h: Math.max(80, bottom - top),
    W: c.width,
    H: c.height,
  }
}
