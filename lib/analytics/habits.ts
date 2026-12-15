import 'server-only'

import { SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import { trackServerEvent } from '@/lib/analytics/server'

// Ticket 369 (habit plan B6): the list-use measure behind Weekly Meaningfully
// Active Users. After the response, best effort, never the list's text.

export function trackListUse(userId: string, listId: string, action: 'shop' | 'cart'): void {
  trackServerEvent({
    event_name: SERVER_ONLY_EVENTS.SAVED_LIST_USED,
    entity_type: 'shopping_list',
    entity_id: listId,
    user_id: userId,
    properties: { action },
  })
}
