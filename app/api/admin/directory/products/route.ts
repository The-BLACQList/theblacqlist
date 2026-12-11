import { saveDirectoryProduct } from '@/lib/marketplace/directoryAdmin'

import { handleSave } from '../_json'

/** Ticket 211: add a product to a directory brand. */
export async function POST(request: Request) {
  return handleSave(request, saveDirectoryProduct)
}
