// A tiny in-memory stand-in for the Supabase query builder: enough of select,
// insert, update, delete and the filters for code that reads what it wrote.

export type Row = Record<string, unknown>

export function fakeDb(tables: Record<string, Row[]>) {
  let nextId = 1
  const fail = new Set<string>()

  function from(table: string) {
    const rows = (tables[table] ??= [])
    const tests: ((r: Row) => boolean)[] = []
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select'
    let patch: Row = {}
    let max = Infinity
    let newest: string | null = null

    const time = (v: unknown) => new Date(String(v)).getTime()
    const run = (): { data: Row[] | null; error: { message: string } | null } => {
      if (fail.has(`${table}.${op}`)) return { data: null, error: { message: 'down' } }
      if (op === 'insert') {
        const row = { id: `new-${nextId++}`, ...patch }
        rows.push(row)
        return { data: [row], error: null }
      }
      let hit = rows.filter((r) => tests.every((t) => t(r)))
      if (newest) hit = [...hit].sort((a, b) => time(b[newest!]) - time(a[newest!]))
      hit = hit.slice(0, max)
      if (op === 'update') hit.forEach((r) => Object.assign(r, patch))
      if (op === 'delete') tables[table] = rows.filter((r) => !hit.includes(r))
      return { data: hit.map((r) => ({ ...r })), error: null }
    }
    const one = async () => {
      const { data, error } = run()
      return { data: data?.[0] ?? null, error }
    }
    const b = {
      select: () => b,
      insert: (row: Row) => ((op = 'insert'), (patch = row), b),
      update: (row: Row) => ((op = 'update'), (patch = row), b),
      delete: () => ((op = 'delete'), b),
      eq: (c: string, v: unknown) => (tests.push((r) => (r[c] ?? null) === v), b),
      in: (c: string, v: readonly unknown[]) => (tests.push((r) => v.includes(r[c])), b),
      gte: (c: string, v: string) => (tests.push((r) => r[c] != null && time(r[c]) >= time(v)), b),
      lte: (c: string, v: string) => (tests.push((r) => r[c] != null && time(r[c]) <= time(v)), b),
      order: (c: string) => ((newest = c), b),
      limit: (n: number) => ((max = n), b),
      maybeSingle: one,
      single: one,
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) =>
        Promise.resolve().then(run).then(ok, no),
    }
    return b
  }

  return {
    client: { from } as never,
    /** "spend_events.delete" answers with an error from now on. */
    breakOn: (step: string) => fail.add(step),
    rows: (table: string) => tables[table] ?? [],
    row: (table: string, id: string) => (tables[table] ?? []).find((r) => r.id === id)!,
  }
}
