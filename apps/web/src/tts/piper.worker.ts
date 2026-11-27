import { Match, Schema } from 'effect'
import { bindWorkerHandler } from '../workers/webgpu.ts'

const WorkerRequest = Schema.Union([
  Schema.TaggedStruct('ListStored', { id: Schema.String }),
  Schema.TaggedStruct('Download', { id: Schema.String, voiceId: Schema.String }),
  Schema.TaggedStruct('Remove', { id: Schema.String, voiceId: Schema.String }),
  Schema.TaggedStruct('Synthesize', { id: Schema.String, voiceId: Schema.String, text: Schema.String }),
])
const decodeWorkerRequest = Schema.decodeUnknownOption(WorkerRequest)

const post = (message: unknown, transfer: Transferable[] = []) => {
  globalThis.postMessage(message, { transfer })
}

const loadPiper = () => import('@mintplex-labs/piper-tts-web')

const waitForStored = async (storedFn: () => Promise<ReadonlyArray<string>>, voiceId: string): Promise<void> => {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const list = await storedFn()
    if (list.includes(voiceId)) return
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 100)
    })
  }
}

const handleListStored = async (id: string): Promise<void> => {
  try {
    const piper = await loadPiper()
    const voices = await piper.stored()
    post({ _tag: 'Stored', id, voices })
  } catch {
    post({ _tag: 'Stored', id, voices: [] })
  }
}

const handleDownload = async (id: string, voiceId: string): Promise<void> => {
  try {
    const piper = await loadPiper()
    await piper.download(voiceId, (progress) => {
      if (progress.total > 0) {
        const percent = Math.min(100, Math.round((progress.loaded / progress.total) * 100))
        post({ _tag: 'Progress', id, voiceId, percent })
      }
    })
    await waitForStored(() => piper.stored(), voiceId)
    post({ _tag: 'Downloaded', id, voiceId })
  } catch (error) {
    post({ _tag: 'Error', id, message: error instanceof Error ? error.message : 'Could not download Piper voice.' })
  }
}

const handleRemove = async (id: string, voiceId: string): Promise<void> => {
  try {
    const piper = await loadPiper()
    await piper.remove(voiceId)
    post({ _tag: 'Removed', id, voiceId })
  } catch (error) {
    post({ _tag: 'Error', id, message: error instanceof Error ? error.message : 'Could not remove Piper voice.' })
  }
}

let activeVoiceId: string | undefined

const handleSynthesize = async (id: string, voiceId: string, text: string): Promise<void> => {
  try {
    const piper = await loadPiper()
    if (activeVoiceId !== undefined && activeVoiceId !== voiceId && '_instance' in piper.TtsSession) {
      Object.defineProperty(piper.TtsSession, '_instance', { value: null, configurable: true, writable: true })
    }
    activeVoiceId = voiceId
    const wavBlob = await piper.predict({ text, voiceId }, (progress) => {
      if (progress.total > 0) {
        const percent = Math.min(100, Math.round((progress.loaded / progress.total) * 100))
        post({ _tag: 'Progress', id, voiceId, percent })
      }
    })
    const buffer = await wavBlob.arrayBuffer()
    post({ _tag: 'Audio', id, voiceId, wavBuffer: buffer }, [buffer])
  } catch (error) {
    post({ _tag: 'Error', id, message: error instanceof Error ? error.message : 'Piper synthesis failed.' })
  }
}

const dispatchRequest = Match.type<typeof WorkerRequest.Type>().pipe(
  Match.tag('ListStored', ({ id }) => handleListStored(id)),
  Match.tag('Download', ({ id, voiceId }) => handleDownload(id, voiceId)),
  Match.tag('Remove', ({ id, voiceId }) => handleRemove(id, voiceId)),
  Match.tag('Synthesize', ({ id, voiceId, text }) => handleSynthesize(id, voiceId, text)),
  Match.exhaustive,
)

bindWorkerHandler(decodeWorkerRequest, dispatchRequest)
