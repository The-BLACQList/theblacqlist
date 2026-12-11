// Ticket 222: what a seller can sell as a download. No server imports, so the
// editor can use the same list and limits in the browser.

export const PRODUCT_FILE_BUCKET = 'product-files'
export const PRODUCT_FILE_MAX_BYTES = 200 * 1024 * 1024
export const PRODUCT_FILES_MAX = 5

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
const startsWith = (h: Uint8Array, bytes: number[], at = 0) => bytes.every((b, i) => h[at + i] === b)

const ZIP = [0x50, 0x4b, 0x03, 0x04]
const isMp4 = (h: Uint8Array) => startsWith(h, ascii('ftyp'), 4)

/** What a seller can sell as a download, by extension. */
export const DIGITAL_FILE_TYPES = {
  pdf: { mime: 'application/pdf', label: 'PDF', matches: (h: Uint8Array) => startsWith(h, ascii('%PDF')) },
  zip: { mime: 'application/zip', label: 'ZIP', matches: (h: Uint8Array) => startsWith(h, ZIP) },
  epub: { mime: 'application/epub+zip', label: 'EPUB', matches: (h: Uint8Array) => startsWith(h, ZIP) },
  mp3: {
    mime: 'audio/mpeg',
    label: 'MP3',
    // An ID3 tag, or straight into an MPEG audio frame (11 sync bits).
    matches: (h: Uint8Array) => startsWith(h, ascii('ID3')) || (h[0] === 0xff && ((h[1] ?? 0) & 0xe0) === 0xe0),
  },
  wav: {
    mime: 'audio/wav',
    label: 'WAV',
    matches: (h: Uint8Array) => startsWith(h, ascii('RIFF')) && startsWith(h, ascii('WAVE'), 8),
  },
  mp4: { mime: 'video/mp4', label: 'MP4', matches: isMp4 },
  m4a: { mime: 'audio/mp4', label: 'M4A', matches: isMp4 },
  png: { mime: 'image/png', label: 'PNG', matches: (h: Uint8Array) => startsWith(h, [0x89, 0x50, 0x4e, 0x47]) },
  jpg: { mime: 'image/jpeg', label: 'JPG', matches: (h: Uint8Array) => startsWith(h, [0xff, 0xd8, 0xff]) },
  jpeg: { mime: 'image/jpeg', label: 'JPG', matches: (h: Uint8Array) => startsWith(h, [0xff, 0xd8, 0xff]) },
} as const

export type DigitalFileExt = keyof typeof DIGITAL_FILE_TYPES

export const DIGITAL_FILE_ACCEPT = Object.keys(DIGITAL_FILE_TYPES)
  .map((e) => `.${e}`)
  .join(',')

export const FILE_TYPE_ERROR = 'That file type is not supported. Upload a PDF, ZIP, EPUB, MP3, WAV, MP4, M4A, PNG or JPG.'
export const FILE_SIZE_ERROR = 'That file is over 200 MB. Compress it or split it and try again.'
export const FILE_CONTENT_ERROR = 'That file does not match its type. Re-save it and try again.'

export function digitalFileExt(filename: string): DigitalFileExt | null {
  const ext = filename.toLowerCase().split('.').pop() ?? ''
  return ext in DIGITAL_FILE_TYPES ? (ext as DigitalFileExt) : null
}

/** A filename safe to show and to send as a download name. */
export function cleanFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? ''
  const cleaned = base
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '')
    .trim()
    .slice(0, 120)
  return cleaned || 'download'
}
