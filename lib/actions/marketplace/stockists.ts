'use server'

import { revalidatePath } from 'next/cache'

import { assertCanPost } from '@/lib/account/standing'
import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { isFeatureEnabled } from '@/lib/env'
import {
  addAdminStockist,
  addOwnerStockist,
  approveStockist,
  declineStockist,
  markStillThere,
  productFromForm,
  removeOwnerStockist,
  storeFromForm,
  type StockistProduct,
  type StockistResult,
} from '@/lib/marketplace/stockists'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Ticket 213: stockists. The checks live in lib/marketplace/stockists.ts;
// these wrap them with the signed-in user, the admin session and the audit log.
// =============================================================================

export type StockistState = null | { ok: true; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> }

const ADMIN_PATH = '/admin/marketplace/stockists'
const OFF = 'Where to Buy isn’t open yet.'

function toState(result: StockistResult, message?: string): StockistState {
  return result.ok ? { ok: true, message } : { ok: false, error: result.error, fieldErrors: result.fieldErrors }
}

/** Only the owner's own dashboard pages are revalidated. */
function revalidateOwner(formData: FormData) {
  const back = formData.get('return_path')?.toString() ?? ''
  if (/^\/dashboard\/(products\/[0-9a-f-]{36}\/edit|brand\/[0-9a-f-]{36})$/i.test(back)) revalidatePath(back)
  revalidatePath(ADMIN_PATH)
}

/** "Add a Store" under Where to Buy, on a seller product or a claimed brand's product. */
export async function addStockistAction(_prev: StockistState, formData: FormData): Promise<StockistState> {
  if (!isFeatureEnabled('marketplaceOpen')) return { ok: false, error: OFF }
  const userDb = await createClient()
  const {
    data: { user },
  } = await userDb.auth.getUser()
  if (!user) return { ok: false, error: 'Sign in to add a store.' }

  const cantPost = await assertCanPost(user.id)
  if (cantPost) return { ok: false, error: cantPost }

  const product = productFromForm(formData)
  if (!product) return { ok: false, error: 'That product could not be found.' }

  const result = await addOwnerStockist({
    userDb,
    service: createServiceClient(),
    userId: user.id,
    product,
    store: storeFromForm(formData),
  })
  if (result.ok) revalidateOwner(formData)
  return toState(result, 'Sent for review. It shows once we approve it.')
}

/** Still There or Remove, on one of the owner's rows. */
export async function ownerStockistAction(_prev: StockistState, formData: FormData): Promise<StockistState> {
  if (!isFeatureEnabled('marketplaceOpen')) return { ok: false, error: OFF }
  const userDb = await createClient()
  const {
    data: { user },
  } = await userDb.auth.getUser()
  if (!user) return { ok: false, error: 'Sign in to update your stores.' }

  const id = formData.get('stockist_id')?.toString() ?? ''
  const intent = formData.get('intent')?.toString()
  let result: StockistResult
  if (intent === 'still_there') result = await markStillThere(createServiceClient(), user.id, id)
  else if (intent === 'remove') result = await removeOwnerStockist(userDb, id)
  else return { ok: false, error: 'Pick Still There or Remove.' }

  if (result.ok) revalidateOwner(formData)
  return toState(result, intent === 'still_there' ? 'Updated today.' : 'Removed.')
}

/** The founder's answer in /admin/marketplace/stockists. */
export async function reviewStockistAction(_prev: StockistState, formData: FormData): Promise<StockistState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: 'You do not have permission to do this.' }

  const id = formData.get('stockist_id')?.toString() ?? ''
  const decision = formData.get('decision')?.toString()
  const db = createServiceClient()
  const cols = 'id, store_id, marketplace_product_id, directory_product_id, status, source, submitted_by, brand_updated_at, reported_missing_at'
  const { data: before } = await db.from('stockists').select(cols).eq('id', id).maybeSingle()
  if (!before) return { ok: false, error: 'That store row could not be found.' }

  let result: StockistResult
  if (decision === 'approve') result = await approveStockist(db, id, admin.user.id)
  else if (decision === 'decline') result = await declineStockist(db, id, admin.user.id)
  else return { ok: false, error: 'Pick Approve or Decline.' }
  if (!result.ok) return toState(result)

  const { data: after } = await db.from('stockists').select(cols).eq('id', id).maybeSingle()
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: decision === 'approve' ? 'stockist.approve' : 'stockist.decline',
    targetTable: 'stockists',
    targetId: id,
    beforeState: before,
    afterState: after ?? null,
  })
  revalidatePath(ADMIN_PATH)
  return { ok: true }
}

/** The founder adds a store for a product, usually an unclaimed brand's. */
export async function adminAddStockistAction(_prev: StockistState, formData: FormData): Promise<StockistState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: 'You do not have permission to do this.' }

  const [kind, id] = (formData.get('product')?.toString() ?? '').split(':')
  const fd = new FormData()
  fd.set('product_kind', kind ?? '')
  fd.set('product_id', id ?? '')
  const product: StockistProduct | null = productFromForm(fd)
  if (!product) return { ok: false, error: 'Pick a product.', fieldErrors: { product: 'Pick a product.' } }

  const db = createServiceClient()
  const result = await addAdminStockist({ service: db, adminId: admin.user.id, product, store: storeFromForm(formData) })
  if (!result.ok) return toState(result)

  await writeAuditLog({
    adminUserId: admin.user.id,
    action: 'stockist.add',
    targetTable: 'stockists',
    targetId: product.id,
    beforeState: null,
    afterState: { product, store: storeFromForm(formData) },
  })
  revalidatePath(ADMIN_PATH)
  return { ok: true, message: 'Added. Approve it below to show it.' }
}
