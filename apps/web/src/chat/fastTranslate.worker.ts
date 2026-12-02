import { Match, Schema } from 'effect'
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
  type ProgressInfo,
} from '../workers/webgpu.ts'

const EN_TO_MUL_ID = 'Xenova/opus-mt-en-mul'
const MUL_TO_EN_ID = 'Xenova/opus-mt-mul-en'
const CACHE_NAME = 'transformers-cache'
const FAST_TRANSLATE_READY_KEY = modelReadyKey('fast-translate')
const BOTH_DIRECTIONS_BYTES = 225_000_000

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

type RunTranslate = (text: string, targetTag?: string) => Promise<string>

const loadedModels = new Map<string, Promise<RunTranslate>>()

const isFastTranslateCached = () => isModelMarkedReady(CACHE_NAME, FAST_TRANSLATE_READY_KEY)

const clearFastTranslateCache = async (): Promise<void> => {
  loadedModels.clear()
  await Promise.all([
    deleteCacheEntries(CACHE_NAME, (url) => url.includes('opus-mt-')),
    clearModelReady(CACHE_NAME, FAST_TRANSLATE_READY_KEY),
    clearPartialDownloads('opus-mt-'),
  ])
}

const resolveTagPrefixIds = (
  tokenizer: {
    readonly convert_tokens_to_ids: (tokens: string[]) => number[]
    readonly unk_token_id: number | null
  },
  targetTag: string | undefined,
): ReadonlyArray<bigint> => {
  if (targetTag === undefined) return []
  const tagId = tokenizer.convert_tokens_to_ids([targetTag])[0]
  if (tagId === undefined || tagId < 0 || tagId === tokenizer.unk_token_id) {
    throw new Error(`Offline translator does not support ${targetTag}.`)
  }
  return [BigInt(tagId)]
}

const extractSequenceTensor = <T>(output: unknown, isTensor: (value: unknown) => value is T): T | null => {
  if (isTensor(output)) return output
  if (typeof output === 'object' && output !== null && 'sequences' in output && isTensor(output.sequences)) {
    return output.sequences
  }
  return null
}

const loadDirection = (
  modelId: string,
  requestId: string,
  onProgress?: (info: ProgressInfo) => void,
): Promise<RunTranslate> => {
  const existing = loadedModels.get(modelId)
  if (existing !== undefined) return existing
  const reporter = onProgress ?? makeWorkerProgressReporter(requestId, 113_000_000)
  const report = (info: ProgressInfo) => {
    reporter(info.file !== undefined ? { ...info, file: `${modelId}/${info.file}` } : info)
  }
  const promise = (async (): Promise<RunTranslate> => {
    const { AutoModelForSeq2SeqLM, AutoTokenizer, Tensor, env } = await import('@huggingface/transformers')
    installResumableFetch(env)
    const [tokenizer, model] = await Promise.all([
      AutoTokenizer.from_pretrained(modelId, { progress_callback: report }),
      AutoModelForSeq2SeqLM.from_pretrained(modelId, { dtype: 'q8', progress_callback: report }),
    ])
    const isTensor = (value: unknown): value is InstanceType<typeof Tensor> => value instanceof Tensor
    return async (input: string, targetTag?: string) => {
      const fullIds = [...resolveTagPrefixIds(tokenizer, targetTag), ...tokenizer.encode(input).map((id) => BigInt(id))]
      const input_ids = new Tensor('int64', BigInt64Array.from(fullIds), [1, fullIds.length])
      const attention_mask = new Tensor('int64', BigInt64Array.from(fullIds.map(() => 1n)), [1, fullIds.length])
      const output: unknown = await model.generate({ input_ids, attention_mask, max_new_tokens: 256 })
      const sequences = extractSequenceTensor(output, isTensor)
      if (sequences === null) return ''
      return (tokenizer.batch_decode(sequences, { skip_special_tokens: true })[0] ?? '').trim()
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
    throw new Error(`Offline translator does not support ${target.code}.`)
  }
  const enToMul = await loadDirection(EN_TO_MUL_ID, requestId)
  return enToMul(englishText, target.opusCode)
}

const cacheHooks = {
  isCached: async () => (loadedModels.has(EN_TO_MUL_ID) && loadedModels.has(MUL_TO_EN_ID)) || isFastTranslateCached(),
  ensureLoaded: async (id: string) => {
    const reporter = makeWorkerProgressReporter(id, BOTH_DIRECTIONS_BYTES)
    await loadDirection(EN_TO_MUL_ID, id, reporter)
    await loadDirection(MUL_TO_EN_ID, id, reporter)
    await markModelReady(CACHE_NAME, FAST_TRANSLATE_READY_KEY)
    return { backend: 'wasm' }
  },
  clear: clearFastTranslateCache,
  downloadError: 'Offline translator download failed.',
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
        message: error instanceof Error ? error.message : 'Offline translation failed.',
      })
    }
  }),
  Match.exhaustive,
)

bindWorkerHandler(decodeWorkerRequest, handleRequest)
