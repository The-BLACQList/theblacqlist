import 'server-only'

import { randomUUID } from 'node:crypto'

import type { SupabaseClient } from '@supabase/supabase-js'

import { PROOF_BUCKET, PROOF_MAX_BYTES } from '@/lib/marketplace/moderation'
import { prepareImage } from '@/lib/media/prepareImage'
import type { Database } from '@/lib/supabase/types'

import { CASE_PHOTOS_MAX } from './cases'

// Ticket 228. Photos a shopper adds to a case, or a seller adds to a dispute
// note. They go to the private 'product-proofs' bucket (service role only,
// shown through 10 minute signed links) under order-cases/{orderId}/. Each is
// re-encoded by prepareImage, which drops EXIF (a phone's GPS position).

type Service = SupabaseClient<Database>

export const CASE_PHOTO_PREFIX = 'order-cases'

export type StoredPhotos = { ok: true; paths: string[] } | { ok: false; error: string }

/** The non-empty files from a form's `photos` inputs. */
export function photoFiles(fd: FormData, field = 'photos'): File[] {
  return fd.getAll(field).filter((v): v is File => typeof v === 'object' && v !== null && 'size' in v && v.size > 0)
}

export async function storeCasePhotos(service: Service, orderId: string, files: File[]): Promise<StoredPhotos> {
  if (files.length > CASE_PHOTOS_MAX) return { ok: false, error: `Add up to ${CASE_PHOTOS_MAX} photos.` }
  const paths: string[] = []
  for (const file of files) {
    if (file.size > PROOF_MAX_BYTES) return fail(service, paths, 'A photo is over 10 MB. Try a smaller one.')
    const prepared = await prepareImage(Buffer.from(await file.arrayBuffer()), file.type)
    if (!prepared.ok) {
      return fail(
        service,
        paths,
        prepared.reason === 'unsupported' ? 'Send JPEG, PNG or WebP photos.' : 'A file could not be read as a photo.'
      )
    }
    const path = `${CASE_PHOTO_PREFIX}/${orderId}/${randomUUID()}.${prepared.ext}`
    const { error } = await service.storage
      .from(PROOF_BUCKET)
      .upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false })
    if (error) return fail(service, paths, 'The upload did not finish. Please try again.')
    paths.push(path)
  }
  return { ok: true, paths }
}

async function fail(service: Service, paths: string[], error: string): Promise<StoredPhotos> {
  await removeCasePhotos(service, paths)
  return { ok: false, error }
}

export async function removeCasePhotos(service: Service, paths: string[]): Promise<void> {
  if (paths.length > 0) await service.storage.from(PROOF_BUCKET).remove(paths)
}

/** 10 minute links for the order page, the seller's orders and the admin. */
export async function casePhotoUrls(service: Service, paths: string[]): Promise<string[]> {
  if (paths.length === 0) return []
  const { data } = await service.storage.from(PROOF_BUCKET).createSignedUrls(paths, 10 * 60)
  return (data ?? []).map((d) => d.signedUrl).filter((u): u is string => !!u)
}
