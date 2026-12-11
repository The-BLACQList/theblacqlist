import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { stripe } from '@/lib/stripe/client'
import { stripeKeyIsLive } from '@/lib/stripe/connect'
import { createServiceClient } from '@/lib/supabase/server'
import { handleAccountDeauthorized, handleAccountUpdated, handlePayoutFailed } from '@/lib/marketplace/connectEvents'
import type { Json } from '@/lib/supabase/types'

// Ticket 224: the Stripe Connect webhook. Events about sellers' connected
// accounts come to their own endpoint in Stripe ("Events on connected
// accounts"), signed with their own secret, STRIPE_CONNECT_WEBHOOK_SECRET.
// The platform webhook (app/api/stripe/webhook) is untouched.
//
// Same safety as the platform webhook: raw-body signature check, a
// livemode mismatch is acknowledged and ignored, stripe_events_processed
// makes a redelivery a no-op, and a handler error is kept in failed_webhooks
// with a 500 so Stripe retries. The handlers are in
// lib/marketplace/connectEvents.ts.

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const sig = request.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET

  if (!sig || !webhookSecret) {
    return NextResponse.json({ error: 'Missing signature or webhook secret' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    const rawBody = await request.text()
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret)
  } catch (err) {
    console.error('[stripe/connect-webhook] Signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  if (event.livemode !== stripeKeyIsLive()) {
    console.error('[stripe/connect-webhook] livemode mismatch, event ignored:', {
      eventId: event.id,
      eventType: event.type,
      eventLivemode: event.livemode,
    })
    return NextResponse.json({ received: true, ignored: 'livemode_mismatch' })
  }

  const supabase = createServiceClient()

  const { data: seen } = await supabase
    .from('stripe_events_processed')
    .select('id')
    .eq('stripe_event_id', event.id)
    .maybeSingle()

  if (seen) {
    return NextResponse.json({ received: true, duplicate: true })
  }

  // Connect events carry the connected account's id on the event.
  const accountId = event.account ?? null

  try {
    switch (event.type) {
      case 'account.updated': {
        // Fetch now rather than trust the snapshot: Stripe does not promise
        // order, and an old event must not roll a seller's state back.
        const snapshot = event.data.object as Stripe.Account
        const current = await stripe.accounts.retrieve(snapshot.id)
        await handleAccountUpdated(supabase, current)
        break
      }
      case 'account.application.deauthorized':
        if (accountId) await handleAccountDeauthorized(supabase, accountId)
        break
      case 'payout.failed':
        if (accountId) await handlePayoutFailed(supabase, accountId, event.data.object as Stripe.Payout)
        break
      default:
        break
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[stripe/connect-webhook] Error handling ${event.type}:`, message)
    await supabase.from('failed_webhooks').insert({
      stripe_event_id: event.id,
      event_type: event.type,
      payload_json: event as unknown as Json,
      error_message: message,
    })
    return NextResponse.json({ error: 'Handler failed' }, { status: 500 })
  }

  const { error: markError } = await supabase
    .from('stripe_events_processed')
    .insert({ stripe_event_id: event.id, event_type: event.type })
  if (markError && markError.code !== '23505') {
    console.error('[stripe/connect-webhook] Failed to mark event processed:', markError.message)
  }

  return NextResponse.json({ received: true })
}
