'use server'

// Ticket 223 (+355): the seller sends a Proof Photo from the Products page.

import { revalidatePath } from 'next/cache'

import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { uploadProofPhoto } from '@/lib/marketplace/proofPhotos'
import { createClient } from '@/lib/supabase/server'

export type ProofPhotoState = { ok: true } | { ok: false; error: string } | null

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function uploadProofPhotoAction(_prev: ProofPhotoState, formData: FormData): Promise<ProofPhotoState> {
  if (!sellingOpen()) return { ok: false, error: SHOP_CLOSED_MESSAGE }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'You must be signed in.' }

  const requestId = formData.get('request_id')?.toString().trim() ?? ''
  if (!UUID.test(requestId)) return { ok: false, error: 'This request is closed or could not be found.' }
  const file = formData.get('photo')
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose a photo first.' }

  const result = await uploadProofPhoto({
    userId: user.id,
    requestId,
    bytes: Buffer.from(await file.arrayBuffer()),
    mime: file.type,
  })
  if (!result.ok) return result
  revalidatePath('/dashboard/products')
  revalidatePath('/admin/marketplace/review')
  return { ok: true }
}
