export const VALID_SHIPPING_OPTIONS = ['shipping', 'pickup', 'both', 'digital', 'none'] as const

export const VALID_DELIVERY_MODES = ['virtual', 'in_person', 'travel', 'hybrid'] as const

// Ticket 308: while FEATURE_MARKETPLACE_OPEN is off, the four product and
// service actions refuse with this before they touch a table.
export const SHOP_CLOSED_MESSAGE =
  "The Marketplace isn't open yet, so products and services can't be added or changed. Nothing was saved."
