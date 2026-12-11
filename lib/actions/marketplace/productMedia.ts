'use server'

// Ticket 222: photo and file actions for the product editor. Photo uploads
// themselves go through POST /api/upload (media_role=product); these arrange
// and remove them, and run the direct upload of a digital product's file.

import { createClient } from '@/lib/supabase/server'
import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { isFeatureEnabled } from '@/lib/env'
import { photoListSchema } from '@/lib/marketplace/productSchema'
import { deleteProductPhoto, saveProductPhotos } from '@/lib/marketplace/productPhotos'
import { attachProductFile, deleteProductFile, startProductFileUpload } from '@/lib/marketplace/productFiles'
import { revalidatePath } from 'next/cache'

type Result<T = object> = ({ success: true } & T) | { error: string }

async function signedInUser(): Promise<{ id: string } | { error: string }> {
  if (!isFeatureEnabled('marketplaceOpen') || !isFeatureEnabled('cart')) return { error: SHOP_CLOSED_MESSAGE }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user ? { id: user.id } : { error: 'You must be signed in.' }
}

const editPath = (productId: string) => `/dashboard/products/${productId}/edit`

export async function saveProductPhotosAction(productId: string, photos: unknown): Promise<Result> {
  const user = await signedInUser()
  if ('error' in user) return user
  const parsed = photoListSchema.safeParse(photos)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Could not save your photos.' }
  const result = await saveProductPhotos({ userId: user.id, productId, photos: parsed.data })
  if (!result.ok) return { error: result.error }
  revalidatePath(editPath(productId))
  return { success: true }
}

export async function deleteProductPhotoAction(imageId: string): Promise<Result> {
  const user = await signedInUser()
  if ('error' in user) return user
  const result = await deleteProductPhoto({ userId: user.id, imageId })
  if (!result.ok) return { error: result.error }
  revalidatePath(editPath(result.productId))
  return { success: true }
}

export async function startProductFileUploadAction(
  productId: string,
  file: { name: string; size: number }
): Promise<Result<{ path: string; token: string }>> {
  const user = await signedInUser()
  if ('error' in user) return user
  const result = await startProductFileUpload({
    userId: user.id,
    productId,
    filename: String(file?.name ?? ''),
    bytes: Number(file?.size),
  })
  return result.ok ? { success: true, path: result.path, token: result.token } : { error: result.error }
}

export async function attachProductFileAction(
  productId: string,
  upload: { path: string; filename: string; sha256: string }
): Promise<Result<{ file: { id: string; filename: string; bytes: number } }>> {
  const user = await signedInUser()
  if ('error' in user) return user
  const result = await attachProductFile({
    userId: user.id,
    productId,
    path: String(upload?.path ?? ''),
    filename: String(upload?.filename ?? ''),
    sha256: String(upload?.sha256 ?? '').toLowerCase(),
  })
  if (!result.ok) return { error: result.error }
  revalidatePath(editPath(productId))
  return { success: true, file: result.file }
}

export async function deleteProductFileAction(fileId: string): Promise<Result> {
  const user = await signedInUser()
  if ('error' in user) return user
  const result = await deleteProductFile({ userId: user.id, fileId })
  if (!result.ok) return { error: result.error }
  revalidatePath(editPath(result.productId))
  return { success: true }
}
