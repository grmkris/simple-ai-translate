export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string
}

export interface SpeechRecognitionResultLike {
  readonly isFinal?: boolean
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined
}

export interface SpeechRecognitionEventLike {
  readonly results: {
    readonly length: number
    readonly [index: number]: SpeechRecognitionResultLike | undefined
  }
}

export interface SpeechRecognitionErrorEventLike {
  readonly error?: string
}

export interface SpeechRecognitionInstance {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  addEventListener(type: 'result', listener: (event: SpeechRecognitionEventLike) => void): void
  addEventListener(
    type: 'error',
    listener: (event: SpeechRecognitionErrorEventLike) => void,
    options?: { once?: boolean },
  ): void
  addEventListener(type: 'end', listener: () => void, options?: { once?: boolean }): void
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

export interface ActiveSpeechRecognition {
  readonly kind: 'browser-speech'
  recognition: SpeechRecognitionInstance | undefined
  committedTranscript: string
  currentSegment: string
  stopping: boolean
  aborted: boolean
  ended: boolean
  errorReason: string | undefined
  onFinished: (() => void) | undefined
}

let lingeringRecognition: SpeechRecognitionInstance | undefined

const isRecognitionConstructor = (value: unknown): value is SpeechRecognitionConstructor => typeof value === 'function'

export const recognitionConstructor = (): SpeechRecognitionConstructor | undefined => {
  const standard: unknown = Object.getOwnPropertyDescriptor(globalThis, 'SpeechRecognition')?.value
  if (isRecognitionConstructor(standard)) return standard
  const prefixed: unknown = Object.getOwnPropertyDescriptor(globalThis, 'webkitSpeechRecognition')?.value
  return isRecognitionConstructor(prefixed) ? prefixed : undefined
}

const extractTranscript = (event: SpeechRecognitionEventLike): string => {
  const parts: string[] = []
  for (let i = 0; i < event.results.length; i += 1) {
    const text = event.results[i]?.[0]?.transcript
    if (text !== undefined && text.trim().length > 0) parts.push(text.trim())
  }
  return parts.join(' ').trim()
}

const combineTranscript = (committed: string, current: string): string => {
  const a = committed.trim()
  const b = current.trim()
  if (a.length === 0) return b
  if (b.length === 0) return a
  return `${a} ${b}`
}

const safeAbort = (instance: SpeechRecognitionInstance | undefined): void => {
  if (instance === undefined) return
  try {
    instance.abort()
  } catch {
    return
  }
}

const cancelSpeechSynthesis = (): void => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    return
  }
}

const releaseAudioConflicts = (): void => {
  cancelSpeechSynthesis()
  if (lingeringRecognition !== undefined) {
    safeAbort(lingeringRecognition)
    lingeringRecognition = undefined
  }
}

const mapRecognitionError = (code: string | undefined): string => {
  if (code === 'not-allowed') return 'Microphone access denied.'
  if (code === 'service-not-allowed' || code === 'language-not-supported') {
    return 'Apple voice does not support this language — download Whisper Base (~78 MB) for all 29 languages.'
  }
  if (code === 'network') {
    return 'Speech service needs internet — or download Whisper Base (~78 MB) for offline voice.'
  }
  if (code === 'audio-capture') return 'Microphone is busy — try again in a second.'
  return 'Could not hear speech.'
}

const markSessionEnded = (session: ActiveSpeechRecognition): void => {
  session.ended = true
  session.onFinished?.()
}

const handleRecognitionError = (
  session: ActiveSpeechRecognition,
  rec: SpeechRecognitionInstance,
  code: string | undefined,
): void => {
  if (session.aborted) return
  if (session.stopping && (code === 'aborted' || code === 'no-speech')) return
  session.errorReason = mapRecognitionError(code)
  safeAbort(rec)
  if (lingeringRecognition === rec) lingeringRecognition = undefined
  markSessionEnded(session)
}

export const startSpeechRecognitionSession = (
  bcp47: string,
  onInterim: (text: string) => void,
): ActiveSpeechRecognition => {
  const Recognition = recognitionConstructor()
  if (Recognition === undefined) {
    throw new Error('Voice input is not supported in this browser — download Whisper Base (~78 MB) in Settings.')
  }
  releaseAudioConflicts()
  const rec = new Recognition()
  rec.lang = bcp47
  rec.interimResults = true
  rec.continuous = false
  rec.maxAlternatives = 1

  const session: ActiveSpeechRecognition = {
    kind: 'browser-speech',
    recognition: rec,
    committedTranscript: '',
    currentSegment: '',
    stopping: false,
    aborted: false,
    ended: false,
    errorReason: undefined,
    onFinished: undefined,
  }
  lingeringRecognition = rec

  rec.addEventListener('result', (event) => {
    const text = extractTranscript(event)
    if (text.length > 0) {
      session.currentSegment = text
      onInterim(combineTranscript(session.committedTranscript, session.currentSegment))
    }
  })

  rec.addEventListener('error', (event) => {
    handleRecognitionError(session, rec, event.error)
  })

  rec.addEventListener('end', () => {
    if (lingeringRecognition === rec) lingeringRecognition = undefined
    if (session.currentSegment.length > 0) {
      session.committedTranscript = combineTranscript(session.committedTranscript, session.currentSegment)
      session.currentSegment = ''
    }
    markSessionEnded(session)
  })

  try {
    rec.start()
  } catch {
    safeAbort(rec)
    if (lingeringRecognition === rec) lingeringRecognition = undefined
    session.errorReason = 'Microphone is busy — try again in a second.'
    markSessionEnded(session)
  }
  return session
}

export const abortSpeechSession = (session: ActiveSpeechRecognition): void => {
  session.aborted = true
  session.stopping = true
  safeAbort(session.recognition)
  if (lingeringRecognition === session.recognition) lingeringRecognition = undefined
  session.ended = true
}

export const finishSpeechSession = (session: ActiveSpeechRecognition): Promise<string> =>
  new Promise((resolve, reject) => {
    session.stopping = true
    let settled = false
    const finalize = (forceAbort: boolean) => {
      if (settled) return
      settled = true
      session.onFinished = undefined
      if (forceAbort) {
        safeAbort(session.recognition)
        if (lingeringRecognition === session.recognition) lingeringRecognition = undefined
      }
      const full = combineTranscript(session.committedTranscript, session.currentSegment)
      if (full.length === 0 && session.errorReason !== undefined) {
        reject(new Error(session.errorReason))
        return
      }
      resolve(full)
    }
    if (session.ended || session.recognition === undefined) {
      finalize(false)
      return
    }
    const timer = setTimeout(() => finalize(true), 1000)
    session.onFinished = () => {
      clearTimeout(timer)
      finalize(false)
    }
    try {
      session.recognition.stop()
    } catch {
      clearTimeout(timer)
      finalize(true)
    }
  })
