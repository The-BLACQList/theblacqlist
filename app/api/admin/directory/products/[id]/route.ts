import { saveDirectoryProduct } from '@/lib/marketplace/directoryAdmin'

import { handleSave } from '../../_json'

/** Ticket 211: edit a directory product. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleSave(request, saveDirectoryProduct, id)
}
