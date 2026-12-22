import { Card } from '@/components/signed-in/kit/Card'

export interface HistoryItem {
  text: string
  at: string | null
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  })

/** What happened to this item, newest last. Times are Eastern, as in analytics. */
export function History({ items }: { items: HistoryItem[] }) {
  return (
    <Card title="History" titleId="history-title">
      <ol className="m-0 grid list-none gap-4 p-0">
        {items.map((h) => (
          <li key={h.text} className="flex gap-3">
            <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-[#85838A]" />
            <div className="min-w-0">
              <p className="m-0 break-words font-body text-base text-ink">{h.text}</p>
              {h.at && (
                <p className="m-0 mt-0.5 font-subhead text-sm text-charcoal">
                  <time dateTime={h.at}>{when(h.at)}</time>
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}
