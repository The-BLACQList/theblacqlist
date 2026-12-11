// Ticket 225. Limits and names the cart shares between server and browser.

/** Per line. The cart_items CHECK says the same. */
export const MAX_LINE_QUANTITY = 20

/** Per cart, saved lines included. The cart_items_line_cap trigger says the same. */
export const MAX_CART_LINES = 50

/** The signed-out cart in localStorage: variant ids and quantities only. */
export const LOCAL_CART_KEY = 'blacqlist.cart.v1'

/** Fired on window whenever the cart changes, with { count } in detail. */
export const CART_CHANGED_EVENT = 'blacqlist:cart-changed'

export const CART_PATH = '/cart'

/**
 * Where Check Out posts (ticket 226). Null turns the button off with a
 * "Checkout opens soon" line, as 225 shipped it.
 */
export const CHECKOUT_PATH: string | null = '/api/checkout'

/** "{n} left" shows on a line at this stock or below. */
export const LOW_STOCK_SHOWN_AT = 5

/** Requests a minute, per signed-in user or per IP when signed out. */
export const CART_RATE_LIMIT = 60
