// Ticket 211: saving directory brands and products from the admin.
//
// The routes under /api/admin/directory are thin: they check the admin and
// hand the JSON body here. Every write uses the service role (the tables have
// no write policies) and leaves an admin audit row.

import { revalidatePath } from 'next/cache'

import { writeAuditLog } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'

import {
  SOURCE_REQUIRED,
  SOURCE_REQUIRED_MESSAGE,
  brandInputSchema,
  brandSourceMissing,
  fieldErrors,
  productInputSchema,
  slugify,
} from './directorySchema'
import { globalSlugTaken, uniqueGlobalSlug } from './globalSlug'

export type SaveResult =
  | { status: 200 | 201; body: { id: string; slug?: string; global_slug?: string } }
  | { status: 400 | 404 | 409 | 422 | 500; body: { error: string; code: string; fieldErrors?: Record<string, string> } }

const invalid = (errors: Record<string, string>): SaveResult => ({
  status: 400,
  body: { error: 'Please fix the errors below.', code: 'VALIDATION_ERROR', fieldErrors: errors },
})

function refresh() {
  revalidatePath('/admin/marketplace/directory', 'layout')
}

/** Create a brand (no id) or edit one. */
export async function saveDirectoryBrand(adminId: string, raw: unknown, id?: string): Promise<SaveResult> {
  const parsed = brandInputSchema.safeParse(raw)
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data

  if (brandSourceMissing(input)) {
    return {
      status: 422,
      body: {
        error: SOURCE_REQUIRED_MESSAGE,
        code: SOURCE_REQUIRED,
        fieldErrors: {
          ...(input.source_url.trim() ? {} : { source_url: 'Required to list the brand.' }),
          ...(input.source_note.trim() ? {} : { source_note: 'Required to list the brand.' }),
        },
      },
    }
  }

  const db = createServiceClient()

  if (id) {
    const { data: before } = await db.from('directory_brands').select('*').eq('id', id).maybeSingle()
    if (!before) return { status: 404, body: { error: 'Brand not found.', code: 'NOT_FOUND' } }
    const { error } = await db
      .from('directory_brands')
      .update({ ...input, updated_by: adminId })
      .eq('id', id)
    if (error) return { status: 500, body: { error: 'Could not save the brand.', code: 'DB_ERROR' } }
    await writeAuditLog({
      adminUserId: adminId,
      action: 'directory_brand_updated',
      targetTable: 'directory_brands',
      targetId: id,
      beforeState: before,
      afterState: input,
    })
    refresh()
    return { status: 200, body: { id, slug: before.slug } }
  }

  const base = slugify(input.name) || `brand-${Date.now().toString(36)}`
  let slug = base
  const { data: clash } = await db.from('directory_brands').select('id').eq('slug', slug).maybeSingle()
  if (clash) slug = `${base}-${Date.now().toString(36)}`

  const { data: created, error } = await db
    .from('directory_brands')
    .insert({ ...input, slug, created_by: adminId, updated_by: adminId })
    .select('id, slug')
    .single()
  if (error || !created) return { status: 500, body: { error: 'Could not save the brand.', code: 'DB_ERROR' } }
  await writeAuditLog({
    adminUserId: adminId,
    action: 'directory_brand_created',
    targetTable: 'directory_brands',
    targetId: created.id,
    afterState: { ...input, slug },
  })
  refresh()
  return { status: 201, body: { id: created.id, slug: created.slug } }
}

/** Create a product (no id) or edit one. */
export async function saveDirectoryProduct(adminId: string, raw: unknown, id?: string): Promise<SaveResult> {
  const parsed = productInputSchema.safeParse(raw)
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data

  const db = createServiceClient()
  const { data: brand } = await db
    .from('directory_brands')
    .select('id, slug')
    .eq('id', input.brand_id)
    .maybeSingle()
  if (!brand) return { status: 404, body: { error: 'Brand not found.', code: 'NOT_FOUND' } }

  if (id) {
    const { data: before } = await db.from('directory_products').select('*').eq('id', id).maybeSingle()
    if (!before) return { status: 404, body: { error: 'Product not found.', code: 'NOT_FOUND' } }
    // The slug is the public address and stays put once made; a brand move
    // would leave it pointing under the old brand's name, so it isn't allowed.
    if (before.brand_id !== input.brand_id) {
      return invalid({ brand_id: 'A product can’t move to another brand. Add it there instead.' })
    }
    const { error } = await db
      .from('directory_products')
      .update({ ...input, updated_by: adminId })
      .eq('id', id)
    if (error) return { status: 500, body: { error: 'Could not save the product.', code: 'DB_ERROR' } }
    await writeAuditLog({
      adminUserId: adminId,
      action: 'directory_product_updated',
      targetTable: 'directory_products',
      targetId: id,
      beforeState: before,
      afterState: input,
    })
    refresh()
    return { status: 200, body: { id, global_slug: before.global_slug } }
  }

  const globalSlug = await uniqueGlobalSlug(db, `${brand.slug}-${slugify(input.name)}`)
  const { data: created, error } = await db
    .from('directory_products')
    .insert({ ...input, global_slug: globalSlug, created_by: adminId, updated_by: adminId })
    .select('id, global_slug')
    .single()
  if (error || !created) {
    // Two saves raced for the same slug; the UNIQUE constraint caught it.
    if (error?.code === '23505' && (await globalSlugTaken(db, globalSlug))) {
      return { status: 409, body: { error: 'That name was just used. Save again.', code: 'SLUG_TAKEN' } }
    }
    return { status: 500, body: { error: 'Could not save the product.', code: 'DB_ERROR' } }
  }
  await writeAuditLog({
    adminUserId: adminId,
    action: 'directory_product_created',
    targetTable: 'directory_products',
    targetId: created.id,
    afterState: { ...input, global_slug: globalSlug },
  })
  refresh()
  return { status: 201, body: { id: created.id, global_slug: created.global_slug } }
}
