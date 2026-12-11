import { NextResponse } from 'next/server'

import { getAdminSession } from '@/lib/admin/guard'
import { prepareImage } from '@/lib/media/prepareImage'
import { SIGNATURE_MISMATCH_CODE, SIGNATURE_MISMATCH_ERROR } from '@/lib/security/file-signature'
import { createServiceClient } from '@/lib/supabase/server'

// Ticket 211: a brand logo or a directory product photo, uploaded by an admin.
// Same bucket and checks as owner photos (listing-media; the bytes must be the
// declared JPEG, PNG or WebP; decoded and re-encoded, which drops metadata), kept
// under directory/ so they never mix with a page's media.

const MAX_BYTES = 8 * 1024 * 1024
const KINDS = new Set(['logo', 'product'])

function bad(error: string, code: string, status: number) {
  return NextResponse.json({ error, code }, { status })
}

export async function POST(request: Request) {
  const session = await getAdminSession()
  if (!session) return bad('Unauthorized', 'UNAUTHORIZED', 401)

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return bad('Invalid form data.', 'VALIDATION_ERROR', 400)
  }

  const file = form.get('file')
  const kind = form.get('kind')?.toString() ?? ''
  if (!(file instanceof File) || file.size === 0) return bad('Choose a photo.', 'VALIDATION_ERROR', 400)
  if (!KINDS.has(kind)) return bad('Invalid kind.', 'VALIDATION_ERROR', 400)
  if (file.size > MAX_BYTES) return bad('Photos can be up to 8 MB.', 'FILE_TOO_LARGE', 413)

  const prepared = await prepareImage(Buffer.from(await file.arrayBuffer()), file.type)
  if (!prepared.ok) {
    return prepared.reason === 'mismatch'
      ? bad(SIGNATURE_MISMATCH_ERROR, SIGNATURE_MISMATCH_CODE, 400)
      : bad('We could not read that image. Re-save it as a JPEG or PNG and try again.', 'INVALID_IMAGE', 400)
  }

  const path = `directory/${kind}s/${crypto.randomUUID()}.${prepared.ext}`
  const { error } = await createServiceClient()
    .storage.from('listing-media')
    .upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false })
  if (error) return bad('Upload failed.', 'UPLOAD_FAILED', 500)

  return NextResponse.json({ path }, { status: 201 })
}
