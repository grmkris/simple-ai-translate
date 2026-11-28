const TARGET_SAMPLE_RATE = 16_000

const WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel && channel.length > 0) {
      const copy = new Float32Array(channel);
      this.port.postMessage(copy, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`

export interface PcmCaptureSession {
  readonly snapshot16k: () => Float32Array
  readonly stopAndRead16k: () => Promise<Float32Array>
  readonly abort: () => Promise<void>
}

export const resampleTo16k = (chunks: ReadonlyArray<Float32Array>, sourceRate: number): Float32Array => {
  let totalSamples = 0
  for (const chunk of chunks) totalSamples += chunk.length
  if (totalSamples === 0) return new Float32Array(0)

  const merged = new Float32Array(totalSamples)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }

  if (sourceRate === TARGET_SAMPLE_RATE || sourceRate <= 0) return merged
  const ratio = sourceRate / TARGET_SAMPLE_RATE
  const outLength = Math.max(1, Math.round(merged.length / ratio))
  const out = new Float32Array(outLength)
  for (let i = 0; i < outLength; i += 1) {
    const pos = i * ratio
    const low = Math.floor(pos)
    const high = Math.min(merged.length - 1, low + 1)
    const frac = pos - low
    out[i] = (merged[low] ?? 0) * (1 - frac) + (merged[high] ?? 0) * frac
  }
  return out
}

const attachWorklet = async (
  context: AudioContext,
  source: MediaStreamAudioSourceNode,
  chunks: Array<Float32Array>,
): Promise<() => void> => {
  if (typeof AudioWorkletNode !== 'undefined' && 'audioWorklet' in context) {
    const blobUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }))
    try {
      await context.audioWorklet.addModule(blobUrl)
      const worklet = new AudioWorkletNode(context, 'pcm-capture-processor')
      worklet.port.addEventListener('message', (event: MessageEvent<unknown>) => {
        if (event.data instanceof Float32Array && event.data.length > 0) {
          chunks.push(event.data)
        }
      })
      worklet.port.start()
      const mute = context.createGain()
      mute.gain.value = 0
      source.connect(worklet)
      worklet.connect(mute)
      mute.connect(context.destination)
      return () => {
        source.disconnect()
        worklet.disconnect()
        mute.disconnect()
        worklet.port.close()
      }
    } catch {
      URL.revokeObjectURL(blobUrl)
    } finally {
      URL.revokeObjectURL(blobUrl)
    }
  }
  const processor = context.createScriptProcessor(4096, 1, 1)
  processor.addEventListener('audioprocess', (event) => {
    const data = event.inputBuffer.getChannelData(0)
    if (data.length > 0) chunks.push(new Float32Array(data))
  })
  const mute = context.createGain()
  mute.gain.value = 0
  source.connect(processor)
  processor.connect(mute)
  mute.connect(context.destination)
  return () => {
    source.disconnect()
    processor.disconnect()
    mute.disconnect()
  }
}

export const startPcmCapture = async (): Promise<PcmCaptureSession> => {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  })
  const context = new AudioContext()
  if (context.state === 'suspended') {
    await context.resume().catch(() => undefined)
  }
  const chunks: Array<Float32Array> = []
  const source = context.createMediaStreamSource(stream)
  const detach = await attachWorklet(context, source, chunks)
  let closed = false

  const closeResources = async () => {
    if (closed) return
    closed = true
    detach()
    for (const track of stream.getTracks()) track.stop()
    await context.close().catch(() => undefined)
  }

  return {
    snapshot16k: () => resampleTo16k(chunks, context.sampleRate),
    stopAndRead16k: async () => {
      const sampleRate = context.sampleRate
      await closeResources()
      return resampleTo16k(chunks, sampleRate)
    },
    abort: closeResources,
  }
}
