import 'server-only'

import { cache } from 'react'
import type { User } from '@supabase/supabase-js'

import { createClient } from './server'

/**
 * The signed-in user, read once per request (ticket 375).
 *
 * A signed-in page view used to ask the Auth server "who is this?" five or
 * six times: the header, the footer, the site tour, the report button, the
 * layout guard and the page itself each called `auth.getUser()`. React
 * `cache()` shares one answer across a single server render, the same way
 * `resolveTourViewer` (lib/tour/witness.ts) does.
 *
 * - Outside a render (server actions, route handlers) `cache()` does not
 *   memoise, so an action that signs in or out never sees a stale user.
 * - Signed out, `getUser()` finds no session cookie and makes no network
 *   call, so signed-out views cost the same as before.
 * - A failed read comes back as no user, exactly as the inline calls did.
 *   It can still throw where they could (e.g. no request scope), so callers
 *   that guarded with try/catch keep doing so.
 */
export const getRequestUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})
