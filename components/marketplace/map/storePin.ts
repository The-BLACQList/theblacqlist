import { PIN_PATH } from '@/components/map/photoPin'

// Ticket 406: one teardrop per store (round 8b, founder 2026-12-18). The
// shopper's stores are filled ink with a white dot, other stores hollow with
// an ink dot, the way 217's map told them apart. No photos, counts or badges.
// The selected pin keeps its size and shows its name tag (option A's pill
// from /map); selection never shows by colour alone. The root is a zero-size
// anchor at the store's point, as on /map (`.blacq-pin` in globals.css).

const SVG_NS = 'http://www.w3.org/2000/svg'

export interface StorePinParts {
  root: HTMLElement
  button: HTMLButtonElement
}

export function buildStorePin(store: { id: string; name: string; picked: boolean }, onSelect: (id: string) => void): StorePinParts {
  const root = document.createElement('div')
  root.className = `blacq-pin blacq-store-pin ${store.picked ? 'blacq-store-pin-mine' : 'blacq-store-pin-other'}`
  root.setAttribute('role', 'group')
  root.setAttribute('aria-label', store.name)
  root.dataset.storeId = store.id

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'blacq-pin-btn'
  button.setAttribute('aria-label', store.name)
  button.setAttribute('aria-pressed', 'false')
  button.setAttribute('aria-haspopup', 'dialog')
  button.dataset.testid = 'store-pin'

  const body = document.createElement('span')
  body.className = 'blacq-pin-body'
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', 'blacq-pin-shape')
  svg.setAttribute('viewBox', '0 0 44 54')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', PIN_PATH)
  svg.appendChild(path)
  body.appendChild(svg)
  const dot = document.createElement('span')
  dot.className = 'blacq-store-pin-dot'
  body.appendChild(dot)
  button.appendChild(body)

  // Present on every pin, shown only on the selected one (CSS), so selecting
  // swaps a class instead of rebuilding the marker.
  const name = document.createElement('span')
  name.className = 'blacq-pin-name'
  name.setAttribute('aria-hidden', 'true')
  name.textContent = store.name
  button.appendChild(name)

  button.addEventListener('click', (event) => {
    // Marker clicks would otherwise bubble into a map click.
    event.stopPropagation()
    onSelect(store.id)
  })
  root.appendChild(button)
  return { root, button }
}

export function setStorePinSelected(parts: StorePinParts, selected: boolean): void {
  parts.root.classList.toggle('blacq-pin-selected', selected)
  parts.button.setAttribute('aria-pressed', String(selected))
  // The selected pin and its tag sit above their neighbours.
  parts.root.style.zIndex = selected ? '2' : ''
}
