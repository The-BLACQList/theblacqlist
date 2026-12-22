// Ticket 428: the plain facts a queue row shows. Pure, so the words are tested.

const DAY = 86_400_000

/** Whole days since it was sent. */
export function waitingDays(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / DAY))
}

/** The Waiting column: "Today", "1 Day", "5 Days". */
export function waitingWords(iso: string, now?: number): string {
  const days = waitingDays(iso, now)
  return days === 0 ? 'Today' : `${days} ${days === 1 ? 'Day' : 'Days'}`
}

/** The tag on a phone card: "New Today", "Waiting 5 Days". */
export function waitingTag(iso: string, now?: number): string {
  const words = waitingWords(iso, now)
  return words === 'Today' ? 'New Today' : `Waiting ${words}`
}

export interface ProofItem {
  key: string
  title: string
  /** A fact the page can check, never a guess. */
  tag?: string
  line: string
  /** A path in the private proof bucket. */
  path?: string
}

const host = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#:]/)[0] ?? ''

/** True when the email is at the website's own domain, or a part of it. */
export function emailMatchesWebsite(
  email: string | null | undefined,
  website: string | null | undefined
): boolean {
  const at = (email ?? '').split('@')[1]?.trim().toLowerCase()
  const site = host(website ?? '')
  if (!at || !site.includes('.')) return false
  return at === site || at.endsWith(`.${site}`) || site.endsWith(`.${at}`)
}

/** What a claimant sent to show the page is theirs. */
export function claimProof(claim: {
  email?: string | null
  phone?: string | null
  files?: string[] | null
  website?: string | null
}): ProofItem[] {
  const items: ProofItem[] = []
  if (claim.email) {
    const match = emailMatchesWebsite(claim.email, claim.website)
    items.push({
      key: 'email',
      title: match ? 'Business Email' : 'Email',
      tag: match ? 'Matches Website' : undefined,
      line: claim.email,
    })
  }
  if (claim.phone) {
    items.push({ key: 'phone', title: 'Phone', line: claim.phone })
  }
  for (const [i, path] of (claim.files ?? []).entries()) {
    items.push({
      key: `file-${i}`,
      title: (claim.files?.length ?? 0) > 1 ? `Proof File ${i + 1}` : 'Proof File',
      tag: path.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Photo',
      line: 'Sent with the claim. Only admins can open it.',
      path,
    })
  }
  return items
}

/** The Proof column: "Business Email and File", "Email", "None Sent". */
export function proofWords(items: ProofItem[]): string {
  const words = [...new Set(items.map((i) => (i.path ? 'File' : i.title)))]
  if (words.length < 2) return words[0] ?? 'None Sent'
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}
