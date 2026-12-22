'use client'

// Ticket 222: the file a buyer downloads, for a digital product. The browser
// uploads straight to private storage through a one-time signed URL (files run
// to 200 MB, past what a Server Action takes), then the server checks what
// landed before it counts. See lib/marketplace/productFiles.ts. Each file is
// then scanned (lib/marketplace/fileScan.ts); buyers get it once it is clean.

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileDown, Loader2, Trash2, Upload } from 'lucide-react'

import { FieldErrorText } from '@/components/signed-in/shop/FieldErrorText'
import { useLookNew } from '@/components/signed-in/LookNew'
import { N_HINT, N_LABEL, N_SECONDARY } from '@/components/signed-in/shop/look'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import {
  attachProductFileAction,
  deleteProductFileAction,
  startProductFileUploadAction,
} from '@/lib/actions/marketplace/productMedia'
import {
  DIGITAL_FILE_ACCEPT,
  FILE_SIZE_ERROR,
  FILE_TYPE_ERROR,
  PRODUCT_FILE_BUCKET,
  PRODUCT_FILE_MAX_BYTES,
  PRODUCT_FILES_MAX,
  digitalFileExt,
} from '@/lib/marketplace/digitalFileTypes'

export interface EditorFile {
  id: string
  filename: string
  bytes: number
  scan_status?: string
}

function size(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

async function sha256Hex(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function ProductFilesPanel({ productId, files }: { productId: string; files: EditorFile[] }) {
  const router = useRouter()
  // The editor's section already has the h2 in the new look.
  const Heading = useLookNew() ? 'h3' : 'h2'
  const inputRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = step !== null
  const full = files.length >= PRODUCT_FILES_MAX
  const checking = files.some((f) => f.scan_status === 'not_scanned')
  const failed = files.some((f) => f.scan_status === 'flagged')

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (inputRef.current) inputRef.current.value = ''
    setError(null)
    if (!file) return
    if (!digitalFileExt(file.name)) return setError(FILE_TYPE_ERROR)
    if (file.size > PRODUCT_FILE_MAX_BYTES) return setError(FILE_SIZE_ERROR)

    try {
      setStep('Getting Ready')
      const [start, sha256] = await Promise.all([
        startProductFileUploadAction(productId, { name: file.name, size: file.size }),
        sha256Hex(file),
      ])
      if ('error' in start) return setError(start.error)

      setStep('Uploading')
      const supabase = createClient()
      const { error: upError } = await supabase.storage
        .from(PRODUCT_FILE_BUCKET)
        .uploadToSignedUrl(start.path, start.token, file)
      if (upError) return setError('Upload failed. Check your connection and try again.')

      setStep('Checking the File')
      const attached = await attachProductFileAction(productId, { path: start.path, filename: file.name, sha256 })
      if ('error' in attached) return setError(attached.error)
      router.refresh()
    } catch {
      setError('Upload failed. Check your connection and try again.')
    } finally {
      setStep(null)
    }
  }

  async function remove(id: string) {
    setError(null)
    setStep('Removing')
    try {
      const result = await deleteProductFileAction(id)
      if ('error' in result) setError(result.error)
      else router.refresh()
    } finally {
      setStep(null)
    }
  }

  return (
    <section className="space-y-3" aria-labelledby="files-title">
      <div>
        <Heading id="files-title" className={cn('font-subhead text-base font-semibold text-brand-black', N_LABEL)}>
          Download Files
        </Heading>
        <p className={cn('font-body text-xs text-charcoal-faint', N_HINT)}>
          What buyers get after they pay. PDF, ZIP, EPUB, MP3, WAV, MP4, M4A, PNG or JPG, up to 200 MB each.
        </p>
      </div>

      {files.length > 0 && (
        <ul className="divide-y divide-charcoal/10 rounded-lg border border-charcoal/10 look-new:rounded-xl look-new:divide-[#E7E6EB] look-new:border-[#E7E6EB]">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-2 look-new:max-sm:flex-wrap" data-product-file="">
              <FileDown className="size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-body text-sm text-brand-black look-new:text-base look-new:text-ink look-new:max-sm:basis-2/3 look-new:whitespace-normal look-new:break-words">{f.filename}</span>
              {f.scan_status === 'not_scanned' && (
                <span className={cn('font-body text-xs text-charcoal-soft', N_HINT)} data-scan="checking">
                  Checking
                </span>
              )}
              {f.scan_status === 'flagged' && (
                <span className="font-body text-xs font-semibold text-red-700 look-new:text-sm look-new:text-[#9E2A2A]" data-scan="failed">
                  Failed Safety Check
                </span>
              )}
              <span className={cn('font-body text-xs text-charcoal-faint', N_HINT)}>{size(f.bytes)}</span>
              <button
                type="button"
                onClick={() => void remove(f.id)}
                disabled={busy}
                aria-label={`Remove ${f.filename}`}
                className="rounded p-1.5 text-charcoal-soft hover:bg-red-50 hover:text-red-700 disabled:opacity-30 look-new:grid look-new:size-11 look-new:place-items-center look-new:rounded-full look-new:text-ink look-new:hover:bg-[#F7E4E4] look-new:hover:text-[#9E2A2A]"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {checking && (
        <p className={cn('font-body text-xs text-charcoal-faint', N_HINT)}>
          We scan each file for viruses before buyers can get it. This takes a few minutes. Refresh the page to see the result.
        </p>
      )}
      {failed && (
        <p className="font-body text-xs text-red-700 look-new:text-sm look-new:text-[#9E2A2A]">
          A file did not pass our safety check, so buyers won&apos;t get it. Remove it and upload a clean copy.
        </p>
      )}

      {full ? (
        <p className={cn('font-body text-xs text-charcoal-faint', N_HINT)}>
          {PRODUCT_FILES_MAX} files added. Remove one to add another.
        </p>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-charcoal/25 bg-[#fafafa] px-4 py-6 text-center look-new:border look-new:border-[#85838A] look-new:bg-white">
        <label className={cn('inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-amber-gold px-6 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-black/40', N_SECONDARY)}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
          {step ?? 'Add a File'}
          <input
            ref={inputRef}
            type="file"
            accept={DIGITAL_FILE_ACCEPT}
            onChange={(e) => void upload(e)}
            disabled={busy}
            className="sr-only"
          />
        </label>
        </div>
      )}

      <FieldErrorText text={error ?? undefined} className="text-sm" />
    </section>
  )
}
