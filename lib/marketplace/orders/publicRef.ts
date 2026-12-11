// Ticket 226. The order number a shopper sees: "BQ-" and 8 characters of
// Crockford base32 (no I, L, O or U), from crypto random bytes. 40 bits, so
// it can't be guessed; the order page still needs the buyer to be signed in.
// The orders table checks the shape; a clash retries (checkout.ts).

import { randomBytes } from 'node:crypto'

export const PUBLIC_REF_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const PUBLIC_REF_PATTERN = /^BQ-[0-9A-HJKMNP-TV-Z]{8}$/

export function newPublicRef(bytes: Uint8Array = randomBytes(8)): string {
  let out = ''
  for (let i = 0; i < 8; i++) out += PUBLIC_REF_ALPHABET[bytes[i]! & 31]
  return `BQ-${out}`
}
