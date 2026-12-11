// A stand-in for the Supabase service client in unit tests (ticket 226).
// Every from() chain is recorded; awaiting it asks `answer` for the result,
// so a test says what each table returns without a database.

export interface FakeQuery {
  table: string
  op: 'select' | 'insert' | 'update' | 'delete'
  cols?: string
  rows?: unknown
  values?: unknown
  filters: [string, string, unknown][]
  single?: 'single' | 'maybe'
}

export type Answer = { data?: unknown; error?: { code?: string; message?: string } | null }

export function fakeService(opts: {
  answer?: (q: FakeQuery) => Answer | undefined
  rpc?: (name: string, args: Record<string, unknown>) => Answer | undefined
}) {
  const queries: FakeQuery[] = []
  const rpcs: { name: string; args: Record<string, unknown> }[] = []
  const client = {
    from(table: string) {
      const q: FakeQuery = { table, op: 'select', filters: [] }
      const filter = (kind: string) => (col: string, value?: unknown) => {
        q.filters.push([kind, col, value])
        return b
      }
      const b = {
        select(cols?: string) {
          if (q.op === 'select') q.cols = cols
          return b
        },
        insert(rows: unknown) {
          q.op = 'insert'
          q.rows = rows
          return b
        },
        update(values: unknown) {
          q.op = 'update'
          q.values = values
          return b
        },
        delete() {
          q.op = 'delete'
          return b
        },
        eq: filter('eq'),
        in: filter('in'),
        is: filter('is'),
        lt: filter('lt'),
        not: (col: string, _op: string, value: unknown) => filter('not')(col, value),
        maybeSingle() {
          q.single = 'maybe'
          return b
        },
        single() {
          q.single = 'single'
          return b
        },
        then<T>(resolve: (v: { data: unknown; error: unknown }) => T, reject?: (e: unknown) => T) {
          queries.push(q)
          const a = opts.answer?.(q) ?? {}
          return Promise.resolve({ data: a.data ?? null, error: a.error ?? null }).then(resolve, reject)
        },
      }
      return b
    },
    async rpc(name: string, args: Record<string, unknown>) {
      rpcs.push({ name, args })
      const a = opts.rpc?.(name, args) ?? {}
      return { data: a.data ?? null, error: a.error ?? null }
    },
  }
  return { client, queries, rpcs }
}
