// =============================================================================
// The file a buyer downloads, for a digital product (ticket 222)
// =============================================================================
// Files can be large (up to 200 MB), past what a Server Action or an API route
// will take in one body. So the browser uploads straight to storage:
//
//   1. startProductFileUpload: the seller asks to upload; we check the type and
//      size they declare and hand back a one-time signed upload URL for a path
//      we choose, in the private product-files bucket.
//   2. The browser uploads there and works out the file's SHA-256 as it goes.
//   3. attachProductFile: we look at what actually landed (its real size and
//      first bytes) before writing the product_files row with the service role.
//      Anything that doesn't match is deleted.
//
// scan_status starts as not_scanned, and attaching sends the file to the
// scanner (lib/marketplace/fileScan.ts). Buyers get it once it is clean.
// =============================================================================

import { createServiceClient } from '@/lib/supabase/server'
import { ownedProduct } from '@/lib/marketplace/productImages'
import { requestScan } from '@/lib/marketplace/fileScan'

type Service = ReturnType<typeof createServiceClient>

import {
  PRODUCT_FILE_BUCKET,
  PRODUCT_FILE_MAX_BYTES,
  PRODUCT_FILES_MAX,
  DIGITAL_FILE_TYPES,
  DIGITAL_FILE_ACCEPT,
  FILE_TYPE_ERROR,
  FILE_SIZE_ERROR,
  FILE_CONTENT_ERROR,
  digitalFileExt,
  cleanFilename,
} from '@/lib/marketplace/digitalFileTypes'

export {
  PRODUCT_FILE_BUCKET,
  PRODUCT_FILE_MAX_BYTES,
  PRODUCT_FILES_MAX,
  DIGITAL_FILE_TYPES,
  DIGITAL_FILE_ACCEPT,
  FILE_TYPE_ERROR,
  FILE_SIZE_ERROR,
  FILE_CONTENT_ERROR,
  digitalFileExt,
  cleanFilename,
}
import type { DigitalFileExt } from '@/lib/marketplace/digitalFileTypes'
export type { DigitalFileExt }

type Refusal = { ok: false; error: string; status: number }

async function digitalProduct(service: Service, userId: string, productId: string) {
  const product = await ownedProduct(service, userId, productId)
  if (!product) return null
  return product.product_kind === 'digital' ? product : null
}

export async function startProductFileUpload(args: {
  userId: string
  productId: string
  filename: string
  bytes: number
}): Promise<{ ok: true; path: string; token: string } | Refusal> {
  const ext = digitalFileExt(args.filename)
  if (!ext) return { ok: false, error: FILE_TYPE_ERROR, status: 400 }
  if (!Number.isSafeInteger(args.bytes) || args.bytes <= 0) return { ok: false, error: FILE_TYPE_ERROR, status: 400 }
  if (args.bytes > PRODUCT_FILE_MAX_BYTES) return { ok: false, error: FILE_SIZE_ERROR, status: 400 }

  const service = createServiceClient()
  const product = await digitalProduct(service, args.userId, args.productId)
  if (!product) return { ok: false, error: 'Product not found.', status: 404 }

  const { count } = await service
    .from('product_files')
    .select('id', { count: 'exact', head: true })
    .eq('product_id', product.id)
  if ((count ?? 0) >= PRODUCT_FILES_MAX) {
    return { ok: false, error: `A product can have ${PRODUCT_FILES_MAX} files. Remove one to add another.`, status: 400 }
  }

  const path = `products/${product.id}/${crypto.randomUUID()}.${ext}`
  const { data, error } = await service.storage.from(PRODUCT_FILE_BUCKET).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: 'Upload failed. Please try again.', status: 500 }
  return { ok: true, path, token: data.token }
}

export async function attachProductFile(args: {
  userId: string
  productId: string
  path: string
  filename: string
  sha256: string
}): Promise<{ ok: true; file: { id: string; filename: string; bytes: number } } | Refusal> {
  const service = createServiceClient()
  const product = await digitalProduct(service, args.userId, args.productId)
  if (!product) return { ok: false, error: 'Product not found.', status: 404 }

  // Only a path we handed out for this product.
  const match = new RegExp(`^products/${product.id}/[0-9a-f-]{36}\\.([a-z0-9]+)$`).exec(args.path)
  const ext = match?.[1] && match[1] in DIGITAL_FILE_TYPES ? (match[1] as DigitalFileExt) : null
  if (!ext) return { ok: false, error: 'Upload failed. Please try again.', status: 400 }
  if (!/^[0-9a-f]{64}$/.test(args.sha256)) return { ok: false, error: 'Upload failed. Please try again.', status: 400 }

  const bucket = service.storage.from(PRODUCT_FILE_BUCKET)
  const refuse = async (error: string): Promise<Refusal> => {
    await bucket.remove([args.path])
    return { ok: false, error, status: 400 }
  }

  const { data: info } = await bucket.info(args.path)
  const size = info?.size ?? 0
  if (!info || size <= 0) return { ok: false, error: 'Upload failed. Please try again.', status: 400 }
  if (size > PRODUCT_FILE_MAX_BYTES) return refuse(FILE_SIZE_ERROR)

  const header = await readHead(bucket, args.path)
  if (!header || !DIGITAL_FILE_TYPES[ext].matches(header)) return refuse(FILE_CONTENT_ERROR)

  const filename = cleanFilename(args.filename)
  const { data: row, error } = await service
    .from('product_files')
    .insert({
      product_id: product.id,
      storage_path: args.path,
      filename,
      mime: DIGITAL_FILE_TYPES[ext].mime,
      bytes: size,
      sha256: args.sha256,
    })
    .select('id')
    .single()
  if (error || !row) return refuse('Upload failed. Please try again.')
  // Best effort: a file that can't be sent now is sent by the cron's sweep.
  await requestScan(service, { id: row.id, product_id: product.id, filename, storage_path: args.path, scan_attempts: 0 }).catch(
    (err: unknown) => console.error(`[file-scan] ${row.id} request threw:`, err instanceof Error ? err.message : err)
  )
  return { ok: true, file: { id: row.id, filename, bytes: size } }
}

export async function deleteProductFile(args: {
  userId: string
  fileId: string
}): Promise<{ ok: true; productId: string } | Refusal> {
  const service = createServiceClient()
  const { data: file } = await service
    .from('product_files')
    .select('id, product_id, storage_path')
    .eq('id', args.fileId)
    .maybeSingle()
  if (!file || !(await ownedProduct(service, args.userId, file.product_id))) {
    return { ok: false, error: 'File not found.', status: 404 }
  }
  const { error } = await service.from('product_files').delete().eq('id', file.id)
  if (error) return { ok: false, error: 'Could not remove the file. Please try again.', status: 500 }
  // Shop sweep M11. A paid order's download grant keeps its own copy of the
  // file's storage path, so a shopper who bought it can still download it.
  // Removing the row hides it from new buyers; the stored file stays while
  // any grant names it, or when that can't be read.
  const { data: grants, error: grantErr } = await service
    .from('download_grants')
    .select('id')
    .contains('files', [{ id: file.id }])
    .limit(1)
  if (!grantErr && (grants ?? []).length === 0) {
    await service.storage.from(PRODUCT_FILE_BUCKET).remove([file.storage_path])
  }
  return { ok: true, productId: file.product_id }
}

/** The first 16 bytes of a stored object, through a short-lived signed URL. */
async function readHead(bucket: ReturnType<Service['storage']['from']>, path: string): Promise<Uint8Array | null> {
  const { data } = await bucket.createSignedUrl(path, 60)
  if (!data?.signedUrl) return null
  try {
    const res = await fetch(data.signedUrl, { headers: { Range: 'bytes=0-15' } })
    if (!res.ok) return null
    return new Uint8Array(await res.arrayBuffer()).slice(0, 16)
  } catch {
    return null
  }
}
