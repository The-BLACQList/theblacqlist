// Shared by the directory admin routes (ticket 211).
import { NextResponse } from 'next/server'

import { getAdminSession } from '@/lib/admin/guard'
import type { SaveResult } from '@/lib/marketplace/directoryAdmin'

type Save = (adminId: string, raw: unknown, id?: string) => Promise<SaveResult>

export async function handleSave(request: Request, save: Save, id?: string): Promise<NextResponse> {
  const session = await getAdminSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, { status: 401 })

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const result = await save(session.user.id, raw, id)
  return NextResponse.json(result.body, { status: result.status })
}
