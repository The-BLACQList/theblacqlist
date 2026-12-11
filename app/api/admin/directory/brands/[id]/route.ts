import { saveDirectoryBrand } from '@/lib/marketplace/directoryAdmin'

import { handleSave } from '../../_json'

/** Ticket 211: edit a directory brand. 422 SOURCE_REQUIRED when listed without a source. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleSave(request, saveDirectoryBrand, id)
}
