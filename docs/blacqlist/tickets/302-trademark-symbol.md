# Ticket 302: ™ on THE BLACQLIST

**Status:** PR open 2026-12-01. Code only, no migration. The merge waits for the founder.

## Why

The founder filed the US trademark application for THE BLACQLIST on 2026-12-01. It is serial 50245390, in standard characters, class 35, and the owner is BLACQList, LLC (ticket 301). They asked Ops to "add the ™ to the site". The mark is applied for, not registered, so it takes ™, never ®.

## What Changed

`components/ui/trademark.tsx`:

- `<Trademark />` is a small raised ™.
- `TRADEMARK_NOTICE` is the footer line.

The ™ goes on the wordmark and on the first prominent mention, not on every mention:

- Header wordmark, on desktop and in the phone menu.
- Wordmarks on the pages that have no header: coming-soon, sign-in and sign-up (the `(auth)` layout), the email confirm page, and `/t`.
- The About page heading: "About The BLACQList™".

Footer legal row: "THE BLACQLIST is a trademark of BLACQList, LLC." It sits under the © line.

The wordmark is text set in Jost beside the gold Q image. The ™ is text too, so the artwork is unchanged.

## Not Changed

- **Page titles and meta descriptions.** A ™ in a browser tab or a search result reads oddly, so it stays out of them.
- **The home page body.** It doesn't name the brand in text; the header wordmark is its first mention.
- **The footer wordmark.** The trademark notice sits right below it.
- **Email templates.** They show the brand only in the © line.

## Tests

`tests/trademark.test.ts`:

- No ® anywhere in app, components or lib.
- ™ follows the wordmark in each place listed above.
- The footer notice text.
