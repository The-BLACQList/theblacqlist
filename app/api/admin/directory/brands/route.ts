import { saveDirectoryBrand } from '@/lib/marketplace/directoryAdmin'

import { handleSave } from '../_json'

/** Ticket 211: add a directory brand. 422 SOURCE_REQUIRED when listed without a source. */
export async function POST(request: Request) {
  return handleSave(request, saveDirectoryBrand)
}
