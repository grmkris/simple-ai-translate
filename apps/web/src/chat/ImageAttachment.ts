import { MAX_MESSAGE_CHARS, type ImageAttachment } from '@simple-ai-translate/protocol'
import { Effect, Schema } from 'effect'

const MAX_DIMENSION = 1280
const JPEG_QUALITY = 0.86
const TEXT_FILE_PATTERN = /\.(?:txt|md|markdown|csv|tsv|json|srt|vtt|xml|yaml|yml|log)$/iu

export class ImageReadError extends Schema.TaggedError<ImageReadError>()('ImageReadError', {
  reason: Schema.String,
}) {}

export type PreparedAttachment =
  | { readonly _tag: 'Image'; readonly image: ImageAttachment }
  | { readonly _tag: 'Text'; readonly name: string; readonly text: string }

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener(
      'load',
      () => {
        if (typeof reader.result === 'string') resolve(reader.result)
        else reject(new Error('Could not read selected image.'))
      },
      { once: true },
    )
    reader.addEventListener('error', () => reject(new Error('Could not read selected image.')), { once: true })
    reader.readAsDataURL(file)
  })

const downscaleImage = (rawDataUrl: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.addEventListener(
      'load',
      () => {
        const longest = Math.max(image.naturalWidth, image.naturalHeight)
        const scale = longest > MAX_DIMENSION ? MAX_DIMENSION / longest : 1
        const width = Math.max(1, Math.round(image.naturalWidth * scale))
        const height = Math.max(1, Math.round(image.naturalHeight * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (ctx === null) {
          resolve(rawDataUrl)
          return
        }
        ctx.drawImage(image, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', JPEG_QUALITY))
      },
      { once: true },
    )
    image.addEventListener('error', () => reject(new Error('Selected file is not a valid image.')), { once: true })
    image.src = rawDataUrl
  })

const isTextAttachment = (file: File): boolean =>
  file.type.startsWith('text/') || file.type === 'application/json' || TEXT_FILE_PATTERN.test(file.name)

let nextAttachmentId = 0

export const prepareFileAttachment = (file: File): Effect.Effect<PreparedAttachment, ImageReadError> =>
  Effect.tryPromise({
    try: async () => {
      if (file.type.startsWith('image/')) {
        const raw = await readFileAsDataUrl(file)
        const encoded = await downscaleImage(raw)
        nextAttachmentId += 1
        return {
          _tag: 'Image' as const,
          image: {
            id: `img-${String(nextAttachmentId)}`,
            name: file.name || 'photo.jpg',
            mimeType: 'image/jpeg' as const,
            dataUrl: encoded,
          },
        }
      }
      if (isTextAttachment(file)) {
        const text = (await file.text()).trim().slice(0, MAX_MESSAGE_CHARS)
        if (text.length === 0) throw new Error('Selected text file is empty.')
        return { _tag: 'Text' as const, name: file.name || 'document.txt', text }
      }
      throw new Error('Attach a photo or text file (.txt, .md, .csv, .json, .srt).')
    },
    catch: (error) =>
      new ImageReadError({ reason: error instanceof Error ? error.message : 'Failed to prepare attachment.' }),
  })
