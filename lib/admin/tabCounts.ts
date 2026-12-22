/**
 * Ticket 428: how many are in each tab, all asked at once. `count` returns a
 * head-only query, so no rows travel.
 */
export async function tabCounts<K extends string>(
  values: readonly K[],
  count: (value: K) => PromiseLike<{ count: number | null }>
): Promise<Record<K, number>> {
  const all = await Promise.all(values.map(async (v) => [v, (await count(v)).count ?? 0] as const))
  return Object.fromEntries(all) as Record<K, number>
}
