import { Schema } from 'effect'

export const LocalLlmId = Schema.Literals(['gemma-3-270m', 'qwen3-0.6b', 'gemma-3-1b', 'gemma-4-e2b'])
export type LocalLlmId = typeof LocalLlmId.Type

export const DEFAULT_LOCAL_LLM_ID: LocalLlmId = 'qwen3-0.6b'

export const LOCAL_LLM_IDS: ReadonlyArray<LocalLlmId> = ['gemma-3-270m', 'qwen3-0.6b', 'gemma-3-1b', 'gemma-4-e2b']

export interface LocalLlmSpec {
  readonly id: LocalLlmId
  readonly repoId: string
  readonly cacheMatch: string
  readonly label: string
  readonly tier: string
  readonly sizeLabel: string
  readonly subtitle: string
  readonly webgpuDtype: 'q4f16'
  readonly wasmDtype: 'q4' | 'int8'
  readonly webgpuBytes: number
  readonly wasmBytes: number
  readonly kind: 'text-generation' | 'multimodal'
  readonly supportsImages: boolean
  readonly appendNoThink: boolean
  readonly modelTag: string
}

export const LOCAL_LLM_SPECS: Readonly<Record<LocalLlmId, LocalLlmSpec>> = {
  'gemma-3-270m': {
    id: 'gemma-3-270m',
    repoId: 'onnx-community/gemma-3-270m-it-ONNX',
    cacheMatch: 'gemma-3-270m-it-ONNX',
    label: 'Gemma 3 270M',
    tier: 'Lite',
    sizeLabel: '~275 MB',
    subtitle: '~275 MB · lightest Google Gemma, fast & safe on iOS',
    webgpuDtype: 'q4f16',
    wasmDtype: 'q4',
    webgpuBytes: 280_000_000,
    wasmBytes: 330_000_000,
    kind: 'text-generation',
    supportsImages: false,
    appendNoThink: false,
    modelTag: 'gemma-3-270m-onnx',
  },
  'qwen3-0.6b': {
    id: 'qwen3-0.6b',
    repoId: 'onnx-community/Qwen3-0.6B-ONNX',
    cacheMatch: 'Qwen3-0.6B',
    label: 'Qwen3 0.6B',
    tier: 'Balanced',
    sizeLabel: '~550 MB',
    subtitle: '~550 MB · balanced 31-language translation & reply drafting',
    webgpuDtype: 'q4f16',
    wasmDtype: 'int8',
    webgpuBytes: 555_000_000,
    wasmBytes: 600_000_000,
    kind: 'text-generation',
    supportsImages: false,
    appendNoThink: true,
    modelTag: 'qwen3-0.6b-onnx',
  },
  'gemma-3-1b': {
    id: 'gemma-3-1b',
    repoId: 'onnx-community/gemma-3-1b-it-ONNX',
    cacheMatch: 'gemma-3-1b-it-ONNX',
    label: 'Gemma 3 1B',
    tier: 'Quality',
    sizeLabel: '~765 MB',
    subtitle: '~765 MB · stronger European languages & tone (best on WebGPU)',
    webgpuDtype: 'q4f16',
    wasmDtype: 'q4',
    webgpuBytes: 775_000_000,
    wasmBytes: 870_000_000,
    kind: 'text-generation',
    supportsImages: false,
    appendNoThink: false,
    modelTag: 'gemma-3-1b-onnx',
  },
  'gemma-4-e2b': {
    id: 'gemma-4-e2b',
    repoId: 'onnx-community/gemma-4-E2B-it-ONNX',
    cacheMatch: 'gemma-4-E2B-it-ONNX',
    label: 'Gemma 4 E2B',
    tier: 'Desktop + Photo',
    sizeLabel: '~3.2 GB',
    subtitle: '~3.2 GB · desktop WebGPU multimodal (text + photo translation)',
    webgpuDtype: 'q4f16',
    wasmDtype: 'q4',
    webgpuBytes: 3_400_000_000,
    wasmBytes: 3_950_000_000,
    kind: 'multimodal',
    supportsImages: true,
    appendNoThink: false,
    modelTag: 'gemma-4-e2b-onnx',
  },
}

const LOCAL_LLM_SET = new Set<string>(LOCAL_LLM_IDS)

export const isLocalLlmId = (value: string): value is LocalLlmId => LOCAL_LLM_SET.has(value)

export const matchesLocalLlmCacheUrl = (modelId: LocalLlmId, url: string): boolean =>
  url.includes(LOCAL_LLM_SPECS[modelId].cacheMatch)

export const resolveActiveLocalLlm = (
  preferred: LocalLlmId,
  cachedIds: ReadonlyArray<LocalLlmId>,
): LocalLlmId | undefined => {
  if (cachedIds.includes(preferred)) return preferred
  return cachedIds[0]
}

export interface ThoughtFilterState {
  closeTag: string | null
}

const THOUGHT_DELIMITERS: ReadonlyArray<readonly [string, string]> = [
  ['<think>', '</think>'],
  ['<|channel>thought', '<channel|>'],
]

const findNextOpenTag = (
  text: string,
): { readonly index: number; readonly open: string; readonly close: string } | null => {
  let best: { readonly index: number; readonly open: string; readonly close: string } | null = null
  for (const [open, close] of THOUGHT_DELIMITERS) {
    const idx = text.indexOf(open)
    if (idx !== -1 && (best === null || idx < best.index)) {
      best = { index: idx, open, close }
    }
  }
  return best
}

export const stripThoughtChunk = (chunk: string, state: ThoughtFilterState): string => {
  let remaining = chunk
  let output = ''
  while (remaining.length > 0) {
    if (state.closeTag !== null) {
      const closeIdx = remaining.indexOf(state.closeTag)
      if (closeIdx === -1) return output
      remaining = remaining.slice(closeIdx + state.closeTag.length)
      state.closeTag = null
    } else {
      const match = findNextOpenTag(remaining)
      if (match === null) {
        output += remaining
        return output
      }
      output += remaining.slice(0, match.index)
      remaining = remaining.slice(match.index + match.open.length)
      state.closeTag = match.close
    }
  }
  return output
}
