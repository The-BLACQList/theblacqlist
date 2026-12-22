// Pure and client-safe: the strength meter (a client component) and the owner
// Cue (server) both read these.

// Short labels and anchors for the finish view (tickets 126 and 129). The
// checklist's own labels are longer, written for a standalone list.
export const FINISH_ITEMS: Record<string, { label: string; anchor: string }> = {
  tagline: { label: 'One-Line Tagline', anchor: '#basics' },
  description: { label: 'About, 100+ Characters', anchor: '#about' },
  logo: { label: 'Logo or Profile Photo', anchor: '#photos' },
  cover: { label: 'Cover Photo', anchor: '#photos' },
  gallery: { label: 'A Second Photo', anchor: '#photos' },
  cta: { label: 'Main Button', anchor: '#main-button' },
  extra_button: { label: 'A Second Button', anchor: '#main-button' },
  contact: { label: 'Phone or Website', anchor: '#contact' },
  hours: { label: 'Hours', anchor: '#hours' },
  // Ticket 403: both read Where to Find Us; the address is on the Contact card.
  where: { label: 'Where to Find Us', anchor: '#contact' },
  service_area: { label: 'Where to Find Us', anchor: '#location' },
  founded_year: { label: 'Year Founded', anchor: '#facts' },
  price_range: { label: 'Price Range', anchor: '#facts' },
  social: { label: 'A Social Link', anchor: '#social' },
  service: { label: 'A Service', anchor: '#services' },
  meta_title: { label: 'Search Title', anchor: '#google' },
  meta_description: { label: 'Search Description', anchor: '#google' },
  niche: { label: 'A Niche', anchor: '#details' },
  sample: { label: 'A Sample Post or Video', anchor: '#video' },
}

export function itemLabel(id: string, fallback: string): string {
  return FINISH_ITEMS[id]?.label ?? fallback
}
