/** Ticket 425: Title Case delivery words, for the list and the editor. The page off keeps its own table. */
export const DELIVERY_WORDS: Record<string, string> = {
  virtual: 'Virtual',
  in_person: 'In Person',
  travel: 'Travels to Client',
  hybrid: 'Virtual and In Person',
}

/** "$38", or "$24.99" when there are cents. The pages off round to the dollar. */
export function listPrice(cents: number): string {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  })
}
