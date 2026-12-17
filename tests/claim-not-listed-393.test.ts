import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Ticket 393: /claim points an owner who isn't listed to the website import.

describe('/claim Not Listed Yet?', () => {
  const page = readFileSync('app/(public)/claim/page.tsx', 'utf8')

  it('shows the same line in the no-results box and under the search', () => {
    expect(page.match(/<NotListedYet \/>/g)).toHaveLength(2)
    expect(page).toContain('Not Listed Yet?')
    expect(page).toContain('Paste your website and we&apos;ll start your page.')
  })

  it('links to the business form', () => {
    expect(page).toMatch(/href="\/add-business\?as=business"[\s\S]{0,200}Start [Ff]rom My Website/)
    expect(page).not.toContain('Add it to The BLACQList')
  })
})
