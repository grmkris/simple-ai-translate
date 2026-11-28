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
  readonly recognition: SpeechRecognitionInstance
  committedTranscript: string
  currentSegment: string
  stopping: boolean
  aborted: boolean
  ended: boolean
  errorReason: string | undefined
}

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

export const startSpeechRecognitionSession = (
  bcp47: string,
  onInterim: (text: string) => void,
): ActiveSpeechRecognition => {
  const Recognition = recognitionConstructor()
  if (Recognition === undefined) {
    throw new Error('Voice input is not supported in this browser — download Whisper Base in Offline models.')
  }
  const recognition = new Recognition()
  recognition.lang = bcp47
  recognition.interimResults = true
  recognition.continuous = true
  recognition.maxAlternatives = 1
  const session: ActiveSpeechRecognition = {
    kind: 'browser-speech',
    recognition,
    committedTranscript: '',
    currentSegment: '',
    stopping: false,
    aborted: false,
    ended: false,
    errorReason: undefined,
  }
  recognition.addEventListener('result', (event) => {
    const text = extractTranscript(event)
    if (text.length > 0) {
      session.currentSegment = text
      onInterim(combineTranscript(session.committedTranscript, session.currentSegment))
    }
  })
  recognition.addEventListener('error', (event) => {
    if (event.error === 'no-speech' && !session.stopping && !session.aborted) return
    session.errorReason =
      event.error === 'not-allowed'
        ? 'Microphone access denied.'
        : event.error === 'language-not-supported'
          ? 'Browser speech does not support this language — download Whisper Base in Offline models.'
          : 'Could not hear speech.'
  })
  recognition.addEventListener('end', () => {
    if (session.currentSegment.length > 0) {
      session.committedTranscript = combineTranscript(session.committedTranscript, session.currentSegment)
      session.currentSegment = ''
    }
    if (!session.stopping && !session.aborted && session.errorReason === undefined) {
      try {
        recognition.start()
        return
      } catch {
        session.ended = true
        return
      }
    }
    session.ended = true
  })
  recognition.start()
  return session
}

export const abortSpeechSession = (session: ActiveSpeechRecognition): void => {
  session.aborted = true
  session.stopping = true
  session.recognition.abort()
}

export const finishSpeechSession = (session: ActiveSpeechRecognition): Promise<string> =>
  new Promise((resolve, reject) => {
    session.stopping = true
    let settled = false
    const finalize = () => {
      if (settled) return
      settled = true
      const full = combineTranscript(session.committedTranscript, session.currentSegment)
      if (full.length === 0 && session.errorReason !== undefined) {
        reject(new Error(session.errorReason))
        return
      }
      resolve(full)
    }
    if (session.ended) {
      finalize()
      return
    }
    const timer = setTimeout(finalize, 2000)
    session.recognition.addEventListener(
      'end',
      () => {
        clearTimeout(timer)
        finalize()
      },
      { once: true },
    )
    session.recognition.stop()
  })
