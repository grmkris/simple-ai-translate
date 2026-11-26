import type { ImageAttachment } from '@simple-ai-translate/protocol'
import { Effect, Schema } from 'effect'

const MAX_DIMENSION = 1280
const JPEG_QUALITY = 0.86

export class ImageReadError extends Schema.TaggedError<ImageReadError>()('ImageReadError', {
  reason: Schema.String,
}) {}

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

let nextAttachmentId = 0

export const prepareImageAttachment = (file: File): Effect.Effect<ImageAttachment, ImageReadError> =>
  Effect.tryPromise({
    try: async () => {
      if (!file.type.startsWith('image/')) throw new Error('Only image files can be attached.')
      const raw = await readFileAsDataUrl(file)
      const encoded = await downscaleImage(raw)
      nextAttachmentId += 1
      return {
        id: `img-${String(nextAttachmentId)}`,
        name: file.name || 'photo.jpg',
        mimeType: 'image/jpeg' as const,
        dataUrl: encoded,
      }
    },
    catch: (error) =>
      new ImageReadError({ reason: error instanceof Error ? error.message : 'Failed to prepare image.' }),
  })
