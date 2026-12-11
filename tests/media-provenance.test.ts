import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { checkProvenance, readIfd0Ascii, xmpTools } from '@/lib/media/provenance'
import { matchGenerator } from '@/lib/media/aiGenerators'

// Ticket 300 (spec from ticket 222): does an image's own metadata say it was
// made by AI? Fixtures are built here rather than checked in, so each one is
// exactly the marker it tests and nothing else.

const base = () => sharp({ create: { width: 16, height: 16, channels: 3, background: '#7a4b2a' } })

const IPTC = 'http://cv.iptc.org/newscodes/digitalsourcetype/'

/** A JPEG with an APP11 segment holding a C2PA-style manifest fragment. */
async function jpegWithApp11(payload: string): Promise<Buffer> {
  const jpeg = await base().jpeg().toBuffer()
  const body = Buffer.concat([Buffer.from('JP'), Buffer.from([0, 1]), Buffer.from(payload, 'utf8')])
  const len = body.length + 2
  const seg = Buffer.concat([Buffer.from([0xff, 0xeb, len >> 8, len & 0xff]), body])
  return Buffer.concat([jpeg.subarray(0, 2), seg, jpeg.subarray(2)])
}

function xmpPacket(inner: string): string {
  return `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" ${inner}</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`
}

/** A PNG with one tEXt chunk added after IHDR. */
async function pngWithText(keyword: string, text: string): Promise<Buffer> {
  const png = await base().png().toBuffer()
  const data = Buffer.concat([Buffer.from(keyword, 'latin1'), Buffer.from([0]), Buffer.from(text, 'latin1')])
  const type = Buffer.from('tEXt', 'latin1')
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([type, data])))
  const ihdrEnd = 8 + 8 + 13 + 4
  return Buffer.concat([png.subarray(0, ihdrEnd), len, type, data, crc, png.subarray(ihdrEnd)])
}

describe('checkProvenance: AI markers', () => {
  it('finds a C2PA trainedAlgorithmicMedia source type in a JPEG manifest', async () => {
    const bytes = await jpegWithApp11(
      `c2pa.actions¡actions\u0081¢faction lc2pa.created qdigitalSourceType x${IPTC}trainedAlgorithmicMedia`
    )
    expect(checkProvenance(bytes)).toEqual({
      aiMade: true,
      signal: 'digital_source_type',
      detail: 'trainedAlgorithmicMedia',
      kind: 'generated',
    })
  })

  it('finds an XMP DigitalSourceType for an AI-altered photo', async () => {
    const bytes = await base()
      .jpeg()
      .withXmp(
        xmpPacket(
          `><Iptc4xmpExt:DigitalSourceType>${IPTC}compositeWithTrainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType>`
        )
      )
      .toBuffer()
    expect(checkProvenance(bytes)).toMatchObject({
      aiMade: true,
      signal: 'digital_source_type',
      detail: 'compositeWithTrainedAlgorithmicMedia',
      kind: 'edited',
    })
  })

  it('finds Adobe Firefly as the XMP CreatorTool', async () => {
    const bytes = await base()
      .jpeg()
      .withXmp(xmpPacket(`xmp:CreatorTool="Adobe Firefly">`))
      .toBuffer()
    expect(checkProvenance(bytes)).toEqual({ aiMade: true, signal: 'xmp_tool', detail: 'Adobe Firefly', kind: 'edited' })
  })

  it('finds a generator named in the EXIF Software tag', async () => {
    const bytes = await base()
      .withExif({ IFD0: { Software: 'Midjourney v6' } })
      .jpeg()
      .toBuffer()
    expect(checkProvenance(bytes)).toEqual({ aiMade: true, signal: 'exif_software', detail: 'Midjourney', kind: 'generated' })
  })

  // EXIF is ASCII: libexif writes the middle dot as "?", which still matches.
  it('reads EXIF in a WebP too', async () => {
    const bytes = await base()
      .withExif({ IFD0: { Software: 'DALL·E 3' } })
      .webp()
      .toBuffer()
    expect(checkProvenance(bytes)).toMatchObject({ aiMade: true, detail: 'DALL-E' })
  })

  it('finds Stable Diffusion generation settings in a PNG', async () => {
    const bytes = await pngWithText(
      'parameters',
      'a loaf of bread on a table\nNegative prompt: blurry\nSteps: 30, Sampler: DPM++ 2M, CFG scale: 7, Seed: 1'
    )
    expect(checkProvenance(bytes)).toEqual({
      aiMade: true,
      signal: 'png_text',
      detail: 'Stable Diffusion',
      kind: 'generated',
    })
  })

  it('finds a ComfyUI graph in a PNG', async () => {
    const bytes = await pngWithText('prompt', '{"3":{"class_type":"KSampler","inputs":{}}}')
    expect(checkProvenance(bytes)).toMatchObject({ aiMade: true, signal: 'png_text' })
  })
})

describe('checkProvenance: no marker means unknown, and unknown is allowed', () => {
  it('passes a plain phone JPEG', async () => {
    const bytes = await base()
      .withExif({ IFD0: { Make: 'Apple', Model: 'iPhone 15', Software: '18.1' } })
      .jpeg()
      .toBuffer()
    expect(checkProvenance(bytes)).toEqual({ aiMade: false, signal: null, detail: null })
  })

  it('passes a photo with no metadata at all', async () => {
    expect(checkProvenance(await base().jpeg().toBuffer()).aiMade).toBe(false)
    expect(checkProvenance(await base().png().toBuffer()).aiMade).toBe(false)
    expect(checkProvenance(await base().webp().toBuffer()).aiMade).toBe(false)
  })

  it('only reads tool fields, never captions that mention a generator', async () => {
    const xmp = await base()
      .jpeg()
      .withXmp(
        xmpPacket(
          `xmp:CreatorTool="Adobe Photoshop 25.0"><dc:description><rdf:Alt><rdf:li xml:lang="x-default">Fresh bread at Firefly Lane Bakery</rdf:li></rdf:Alt></dc:description>`
        )
      )
      .toBuffer()
    expect(checkProvenance(xmp).aiMade).toBe(false)

    const exif = await base()
      .withExif({ IFD0: { ImageDescription: 'Midjourney-style mural we painted', Software: 'Lightroom' } })
      .jpeg()
      .toBuffer()
    expect(checkProvenance(exif).aiMade).toBe(false)
  })

  it('does not count everyday edits as AI', async () => {
    const bytes = await base()
      .jpeg()
      .withXmp(xmpPacket(`xmp:CreatorTool="Snapseed">`))
      .toBuffer()
    expect(checkProvenance(bytes).aiMade).toBe(false)
  })

  it('never throws on bytes that are not an image or are cut short', async () => {
    expect(checkProvenance(new Uint8Array(0)).aiMade).toBe(false)
    expect(checkProvenance(Buffer.from('<html>not a photo</html>')).aiMade).toBe(false)
    const jpeg = await base().withExif({ IFD0: { Software: 'Midjourney' } }).jpeg().toBuffer()
    for (const n of [3, 10, 30, 60]) expect(() => checkProvenance(jpeg.subarray(0, n))).not.toThrow()
    expect(checkProvenance(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x01])).aiMade).toBe(false)
  })
})

describe('the helpers', () => {
  it('names generators only on a whole-word match', () => {
    expect(matchGenerator('DALL-E 3')).toBe('DALL-E')
    expect(matchGenerator('Stable Diffusion XL')).toBe('Stable Diffusion')
    expect(matchGenerator('Leonardo.Ai')).toBe('Leonardo.Ai')
    expect(matchGenerator('Google Imagen 3')).toBe('Google Imagen')
    expect(matchGenerator('Editor de imagen')).toBeNull()
    expect(matchGenerator('Adobe Photoshop 25.0')).toBeNull()
    expect(matchGenerator('')).toBeNull()
    expect(matchGenerator(null)).toBeNull()
  })

  it('reads CreatorTool in attribute and element form', () => {
    expect(xmpTools('<x xmp:CreatorTool="Midjourney"/>')).toEqual(['Midjourney'])
    expect(xmpTools('<xmp:CreatorTool>Ideogram</xmp:CreatorTool>')).toEqual(['Ideogram'])
    expect(xmpTools('<rdf:li stEvt:softwareAgent="Adobe Firefly"/>')).toEqual(['Adobe Firefly'])
  })

  it('reads IFD0 Software in both byte orders', () => {
    // Big-endian TIFF, one entry: Software (0x0131), ASCII, "Ideogram\0" at offset 26.
    const be = Buffer.alloc(40)
    be.write('MM', 0, 'latin1')
    be.writeUInt16BE(42, 2)
    be.writeUInt32BE(8, 4)
    be.writeUInt16BE(1, 8)
    be.writeUInt16BE(0x0131, 10)
    be.writeUInt16BE(2, 12)
    be.writeUInt32BE(9, 14)
    be.writeUInt32BE(26, 18)
    be.write('Ideogram\0', 26, 'latin1')
    expect(readIfd0Ascii(be, 0x0131)).toBe('Ideogram')

    const le = Buffer.alloc(40)
    le.write('II', 0, 'latin1')
    le.writeUInt16LE(42, 2)
    le.writeUInt32LE(8, 4)
    le.writeUInt16LE(1, 8)
    le.writeUInt16LE(0x0131, 10)
    le.writeUInt16LE(2, 12)
    le.writeUInt32LE(4, 14)
    le.write('Abc\0', 18, 'latin1')
    expect(readIfd0Ascii(le, 0x0131)).toBe('Abc')
  })
})
