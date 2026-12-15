import type { VercelConfig } from '@vercel/config/v1'

// Config-as-code for the Vercel project (team the-blacql-ist / theblacqlist).
// Pins only what is deliberately true today so build settings are reviewable
// and versioned instead of living solely in the dashboard. Environment
// variables stay in the dashboard (secrets never belong in the repo), and the
// Git integration (main → production, PRs → preview) is platform behavior.
export const config: VercelConfig = {
  framework: 'nextjs',
  buildCommand: 'pnpm build',
  installCommand: 'pnpm install --frozen-lockfile',
  // Scheduled work. Crons are created for production deployments only, so a
  // preview never sweeps anything — which is the behavior we want, since the
  // sweeps write to whichever database the deployment is bound to.
  crons: [
    // 08:00 UTC, roughly 4am ET: expire unreviewed AI suggestions past their
    // window, unpublish job postings whose paid window has closed, and
    // unpublish events that are over.
    // See lib/services/expiry/sweeps.ts.
    { path: '/api/cron/expiry', schedule: '0 8 * * *' },
    // 07:00 UTC, roughly 3am ET: embed listings that are new or changed for
    // meaning search (ticket 259). Does nothing while FEATURE_SEMANTIC_SEARCH
    // is off. See lib/services/listingEmbeddings.ts.
    { path: '/api/cron/embeddings', schedule: '0 7 * * *' },
    // 09:00 UTC Monday, roughly 5am ET: award the weekly Featured badge for
    // the week that just ended. See lib/featured/award.ts.
    { path: '/api/cron/featured', schedule: '0 9 * * 1' },
    // Every hour: the silent-break canary (ticket 296). Reports to Sentry as
    // the `early-warning` cron monitor. See lib/health/canary.ts.
    { path: '/api/cron/early-warning', schedule: '0 * * * *' },
    // 06:00 UTC, roughly 2am ET: the Shop's INFORM check (ticket 224).
    // Recounts seller sales and moves each seller's details status on. Off
    // while FEATURE_CART is off. See lib/marketplace/informJob.ts.
    { path: '/api/cron/inform', schedule: '0 6 * * *' },
    // Every 15 minutes: Shop seller transfers and the ship-by clock (ticket
    // 227). Pays parts that are due, sends ship-by reminders and delay
    // notices, auto-cancels parts 7 days late, marks parts delivered after 14
    // days. Off while FEATURE_CART is off. See
    // lib/marketplace/orders/fulfilmentJob.ts.
    { path: '/api/cron/marketplace-transfers', schedule: '*/15 * * * *' },
    // Every hour at :20: the habit emails (ticket 365). Reorder reminders,
    // back in stock, new on your lists, new posts from saved businesses, each
    // to members who turned it on, in their local hours. Off while
    // FEATURE_HABITS is off. See lib/notify/notifyJob.tsx.
    { path: '/api/cron/notify', schedule: '20 * * * *' },
  ],
}

export default config
