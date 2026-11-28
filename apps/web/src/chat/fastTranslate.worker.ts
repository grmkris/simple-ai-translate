import { Match, Option, Schema } from 'effect'
import { clearPartialDownloads, installResumableFetch } from '../workers/resumableFetch.ts'
import {
  bindWorkerHandler,
  clearModelReady,
  deleteCacheEntries,
  handleWorkerCacheMeta,
  isModelMarkedReady,
  makeWorkerProgressReporter,
  markModelReady,
  modelReadyKey,
  postWorkerMessage,
} from '../workers/webgpu.ts'

const EN_TO_MUL_ID = 'Xenova/opus-mt-en-mul'
const MUL_TO_EN_ID = 'Xenova/opus-mt-mul-en'
const CACHE_NAME = 'transformers-cache'

const WorkerRequest = Schema.Union([
  Schema.TaggedStruct('CheckCached', { id: Schema.String }),
  Schema.TaggedStruct('Download', { id: Schema.String }),
  Schema.TaggedStruct('Remove', { id: Schema.String }),
  Schema.TaggedStruct('Translate', {
    id: Schema.String,
    text: Schema.String,
    from: Schema.String,
    targets: Schema.Array(
      Schema.Struct({
        code: Schema.String,
        opusCode: Schema.optionalKey(Schema.String),
      }),
    ),
  }),
])
const decodeWorkerRequest = Schema.decodeUnknownOption(WorkerRequest)

const SingleTranslation = Schema.Struct({ translation_text: Schema.String })
const ListTranslation = Schema.Array(SingleTranslation)
const decodeSingleTranslation = Schema.decodeUnknownOption(SingleTranslation)
const decodeListTranslation = Schema.decodeUnknownOption(ListTranslation)

type RunTranslate = (text: string) => Promise<string>

const loadedModels = new Map<string, Promise<RunTranslate>>()

const extractTranslatedText = (value: unknown): string => {
  const single = decodeSingleTranslation(value)
  if (Option.isSome(single)) return single.value.translation_text.trim()
  const list = decodeListTranslation(value)
  if (Option.isSome(list)) {
    return list.value
      .map((item) => item.translation_text)
      .join(' ')
      .trim()
  }
  return ''
}

const FAST_TRANSLATE_READY_KEY = modelReadyKey('fast-translate')

const isFastTranslateCached = () => isModelMarkedReady(CACHE_NAME, FAST_TRANSLATE_READY_KEY)

const clearFastTranslateCache = async (): Promise<void> => {
  loadedModels.clear()
  await Promise.all([
    deleteCacheEntries(CACHE_NAME, (url) => url.includes('opus-mt-')),
    clearModelReady(CACHE_NAME, FAST_TRANSLATE_READY_KEY),
    clearPartialDownloads('opus-mt-'),
  ])
}

const loadDirection = (modelId: string, requestId: string): Promise<RunTranslate> => {
  const existing = loadedModels.get(modelId)
  if (existing !== undefined) return existing
  const promise = (async (): Promise<RunTranslate> => {
    const { env, pipeline } = await import('@huggingface/transformers')
    installResumableFetch(env)
    const translator = await pipeline('translation', modelId, {
      dtype: 'q8',
      progress_callback: makeWorkerProgressReporter(requestId, 108_000_000),
    })
    if (modelId === EN_TO_MUL_ID) {
      await markModelReady(CACHE_NAME, FAST_TRANSLATE_READY_KEY)
    }
    return async (input: string) => {
      const result: unknown = await translator(input)
      return extractTranslatedText(result)
    }
  })().catch((error: unknown) => {
    loadedModels.delete(modelId)
    throw error
  })
  loadedModels.set(modelId, promise)
  return promise
}

const translateSingleTarget = async (
  requestId: string,
  text: string,
  from: string,
  target: { readonly code: string; readonly opusCode?: string },
): Promise<string> => {
  if (from === target.code) return text.trim()
  const englishText = from === 'en' ? text.trim() : await (await loadDirection(MUL_TO_EN_ID, requestId))(text.trim())
  if (target.code === 'en') return englishText
  if (target.opusCode === undefined) {
    throw new Error(`Fast translator does not cover ${target.code} yet.`)
  }
  const enToMul = await loadDirection(EN_TO_MUL_ID, requestId)
  return enToMul(`${target.opusCode} ${englishText}`)
}

const cacheHooks = {
  isCached: async () => loadedModels.size > 0 || (await isFastTranslateCached()),
  ensureLoaded: async (id: string) => {
    await loadDirection(EN_TO_MUL_ID, id)
    return { backend: 'wasm' }
  },
  clear: clearFastTranslateCache,
  downloadError: 'Fast translator download failed.',
}

const handleRequest = Match.type<typeof WorkerRequest.Type>().pipe(
  Match.tag('CheckCached', (req) => handleWorkerCacheMeta(req, cacheHooks)),
  Match.tag('Download', (req) => handleWorkerCacheMeta(req, cacheHooks)),
  Match.tag('Remove', (req) => handleWorkerCacheMeta(req, cacheHooks)),
  Match.tag('Translate', async ({ id, text, from, targets }) => {
    try {
      if (targets.length === 1 && targets[0] !== undefined) {
        const translated = await translateSingleTarget(id, text, from, targets[0])
        postWorkerMessage({ _tag: 'Translated', id, text: translated })
        return
      }
      const sections: string[] = []
      for (const target of targets) {
        const translated = await translateSingleTarget(id, text, from, target)
        sections.push(`===${target.code}\n${translated}`)
      }
      postWorkerMessage({ _tag: 'Translated', id, text: sections.join('\n') })
    } catch (error) {
      postWorkerMessage({
        _tag: 'Error',
        id,
        message: error instanceof Error ? error.message : 'Fast offline translation failed.',
      })
    }
  }),
  Match.exhaustive,
)

bindWorkerHandler(decodeWorkerRequest, handleRequest)
