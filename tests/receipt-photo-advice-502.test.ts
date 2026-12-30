// Ticket 502: Add a Receipt says what to cover before a photo is added, and
// who can see it, beside the photo instead of inside More Options.
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { RECEIPT_COVER_ADVICE, ReceiptPhotoField } from '@/components/spend/ReceiptPhotoField'
import { receiptPrivacyNote } from '@/lib/spend/owner-receipts'

const text = (hasStoredPhoto: boolean, ownerReview = true) =>
  renderToStaticMarkup(
    createElement(ReceiptPhotoField, {
      file: null,
      onChange: () => {},
      hasStoredPhoto,
      privacyNote: receiptPrivacyNote(ownerReview),
      focusKey: 0,
    })
  )
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')

describe('the receipt photo advice', () => {
  it('says what to cover and what to leave showing', () => {
    expect(text(false)).toContain(
      "Take a clear photo of the whole receipt. Cover card details or anything else you don't want to share, but leave the business name, date and total showing."
    )
  })

  it('says it again when a stored photo can be replaced', () => {
    const edit = text(true)
    expect(edit).toContain('Your photo is attached.')
    expect(edit).toContain(RECEIPT_COVER_ADVICE)
    expect(edit).not.toContain('Take a clear photo')
  })

  it('says who can see it beside the photo, following the owner review switch', () => {
    expect(text(false)).toContain('the business you bought from can see your receipt')
    expect(text(false, false)).not.toContain('the business you bought from')
    expect(text(false, false)).toContain('can see your receipt')
  })

  it('no longer keeps that note inside More Options', () => {
    const form = readFileSync(path.resolve(__dirname, '../components/spend/ReceiptSubmissionForm.tsx'), 'utf8')
    expect(form.match(/receiptPrivacyNote\(ownerReview\)/g)).toHaveLength(1)
    expect(form.indexOf('receiptPrivacyNote(ownerReview)')).toBeLessThan(form.indexOf('More Options'))
    expect(form).toContain('We use anonymized totals to power the community spend map.')
  })
})
