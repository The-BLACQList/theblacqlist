# Ticket 297: Big Phone Photos on Receipts

**Status:** Merged #439 (`3486951`) 2026-11-30 on the founder's OK. Code only, no migration. Prod checked after the merge: CI green, Vercel deploy success, `/api/health` 200.

## Why

The receipt photo goes up inside a server action, and Vercel refuses a request body over about 4.5 MB before the action runs. The form said "up to 10 MB" and checked 10 MB, so a 5 to 10 MB phone photo passed the form and then failed with no reason given. Phone photos are often that size. The same cap hit "Read My Receipt".

The founder approved the fix before launch on 2026-11-30 ("ok").

## What Changed

| Where | Change |
| --- | --- |
| `lib/spend/shrink-receipt-photo.ts` | New. A photo over 1.5 MB is redrawn in the browser as a JPEG of at most about 5 megapixels (1936 × 2582 for a phone photo), quality 0.85. If that's still over the limit, it tries again at half the pixels, up to three times. |
| `components/spend/ReceiptPhotoField.tsx` | A chosen photo is shrunk before the form gets it, so the upload, the preview and Read My Receipt all use the smaller copy. While it's being prepared, "Getting your photo ready…" shows and nothing is attached. If the reader picks again mid-way, only the latest choice is used. |
| `lib/spend/receipt-input.ts` | The limit is now 4 MB (`MAX_RECEIPT_BYTES`), under what Vercel lets through. The server error says "File must be under 4 MB." |
| Form copy | "…JPEG, PNG, WebP, HEIC or PDF. Big photos are made smaller for you; a PDF must be under 4 MB." |

**What stays as it is:**

- Small files (1.5 MB or less) go as they are, so screenshots keep every pixel.
- A PDF is never touched.
- If the browser can't open the photo (a HEIC outside Safari, say), or the copy isn't smaller, the original goes and the 4 MB check names the limit.

**Privacy:** the redrawn copy carries no EXIF data, so a photo's location is no longer uploaded with it.

**Tests:**
- `tests/receipt-photo-shrink-297.test.ts` covers:
  - which files are shrunk;
  - the shape kept and a long receipt still tall enough to read;
  - the retry until it fits;
  - the original kept when the browser can't open or draw it, or the copy isn't smaller;
  - the field handing on only the latest choice.
- The two old 10 MB tests now check 4 MB.

## Left As Is

- **A PDF over 4 MB** is refused with the limit named. Sending large files straight to storage (as Documents does, ticket 194) is post-launch if real receipts need it.
- **Old ticket docs** (030, 063, 162 and the community spend report) still say 10 MB. They record what was built then.
