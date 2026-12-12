import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { CartClient } from '@/components/marketplace/cart/CartClient'
import { getCartForUser } from '@/lib/marketplace/cart/getCart'
import { guestCheckoutOpen } from '@/lib/marketplace/orders/guestLink'
import { isShopSelling } from '@/lib/marketplace/purchasable'
import { createClient } from '@/lib/supabase/server'

// Ticket 225. One cart, many shops (board R3-2 B). A 404 until the Shop is
// selling (FEATURE_CART and FEATURE_MARKETPLACE_OPEN). Signed in, the cart
// is read here; signed out, the browser brings its own (CartClient).

export const metadata: Metadata = {
  title: 'Your Cart',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function CartPage() {
  if (!isShopSelling()) notFound()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const initialView = user ? await getCartForUser(supabase, user.id) : null

  return (
    <div className="min-h-screen bg-off-white">
      <div className="mx-auto max-w-6xl px-4 py-8 md:px-6 lg:px-8">
        <CartClient signedIn={!!user} guestCheckout={guestCheckoutOpen()} initialView={initialView} />
      </div>
    </div>
  )
}
