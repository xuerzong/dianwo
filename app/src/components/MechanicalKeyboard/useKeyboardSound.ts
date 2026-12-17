import { useCallback, useEffect, useRef } from 'react'
import {
  CONTROL_X,
  KEY_META,
  SWITCH_SPRITES,
  WENSITY_SOUND_URL,
  type SpriteSegment,
  type SwitchType,
} from './constants'

const bufferCache = new Map<string, Promise<AudioBuffer | null>>()
const lastSegmentIndex = new Map<string, number>()

export const loadSwitchBuffer = (url: string) => {
  const cached = bufferCache.get(url)
  if (cached) {
    return cached
  }

  const promise = fetch(url)
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .then((buffer) => {
      if (!buffer || typeof OfflineAudioContext === 'undefined') {
        return null
      }
      return new OfflineAudioContext(1, 1, 44100).decodeAudioData(buffer)
    })
    .catch(() => null)

  bufferCache.set(url, promise)
  return promise
}

const pickSegment = (segments: SpriteSegment[], key: string): SpriteSegment => {
  let index = Math.floor(Math.random() * segments.length)
  const last = lastSegmentIndex.get(key)

  if (segments.length > 1 && index === last) {
    index = (index + 1) % segments.length
  }

  lastSegmentIndex.set(key, index)
  return segments[index]
}

interface KeyboardSoundOptions {
  enableSound: boolean
  soundUrl?: string
  switchType?: SwitchType
  volume: number
}

export const useKeyboardSound = ({
  enableSound,
  soundUrl = WENSITY_SOUND_URL,
  switchType = 'linear',
  volume,
}: KeyboardSoundOptions) => {
  const contextRef = useRef<AudioContext | null>(null)
  const bufferRef = useRef<{ url: string; buffer: AudioBuffer } | null>(null)
  const volumeRef = useRef(volume)
  const switchTypeRef = useRef(switchType)
  const enabledRef = useRef(enableSound)

  volumeRef.current = volume
  switchTypeRef.current = switchType
  enabledRef.current = enableSound

  useEffect(() => {
    if (!enableSound) {
      return
    }

    let cancelled = false

    loadSwitchBuffer(soundUrl).then((buffer) => {
      if (!cancelled && buffer) {
        bufferRef.current = { url: soundUrl, buffer }
      }
    })

    return () => {
      cancelled = true
    }
  }, [enableSound, soundUrl])

  const getContext = useCallback(() => {
    if (typeof window === 'undefined') {
      return null
    }

    if (!contextRef.current) {
      const AudioContextClass =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext

      if (!AudioContextClass) {
        return null
      }
      contextRef.current = new AudioContextClass()
    }

    if (contextRef.current.state === 'suspended') {
      contextRef.current.resume()
    }

    return contextRef.current
  }, [])

  const createOutput = useCallback(
    (pan: number, level: number) => {
      if (!enabledRef.current || level <= 0) {
        return null
      }

      const loaded = bufferRef.current
      if (!loaded || loaded.url !== soundUrl) {
        return null
      }

      const context = getContext()
      if (!context) {
        return null
      }

      const gain = context.createGain()
      gain.gain.value = Math.min(1, level)

      if (typeof context.createStereoPanner === 'function') {
        const panner = context.createStereoPanner()
        panner.pan.value = (pan - 0.5) * 0.6
        gain.connect(panner).connect(context.destination)
      } else {
        gain.connect(context.destination)
      }

      return { buffer: loaded.buffer, context, output: gain }
    },
    [getContext, soundUrl]
  )

  const playKey = useCallback(
    (code: string, phase: 'down' | 'up') => {
      const meta = KEY_META[code]
      const output = createOutput(meta?.x ?? 0.5, volumeRef.current)
      if (!output) {
        return
      }

      const sprite = SWITCH_SPRITES[switchTypeRef.current] ?? SWITCH_SPRITES.linear
      const special = sprite.keys[code]?.[phase]
      const segment =
        special ?? pickSegment(phase === 'down' ? sprite.down : sprite.up, `${code}:${phase}`)
      const playbackRate =
        special || meta?.size === 'unit' ? 1 : meta?.size === 'space' ? 0.88 : 0.93

      const source = output.context.createBufferSource()
      source.buffer = output.buffer
      source.playbackRate.value = playbackRate * (1 + (Math.random() * 2 - 1) * 0.015)
      source.connect(output.output)
      source.start(0, segment[0] / 1000, segment[1] / 1000)
    },
    [createOutput]
  )

  const playDetent = useCallback(
    (level: number) => {
      const output = createOutput(CONTROL_X, level * 0.45)
      if (!output) {
        return
      }

      const sprite = SWITCH_SPRITES[switchTypeRef.current] ?? SWITCH_SPRITES.linear
      const segment = pickSegment(sprite.up, 'detent')
      const source = output.context.createBufferSource()
      source.buffer = output.buffer
      source.playbackRate.value = 1.7 * (1 + (Math.random() * 2 - 1) * 0.02)
      source.connect(output.output)
      source.start(0, segment[0] / 1000, Math.min(segment[1], 28) / 1000)
    },
    [createOutput]
  )

  useEffect(() => {
    return () => {
      contextRef.current?.close()
      contextRef.current = null
    }
  }, [])

  return { playKey, playDetent }
}

export const playWensityKeyboardSample = async (
  volume: number,
  switchType: SwitchType = 'linear'
) => {
  if (volume <= 0) {
    return
  }

  const AudioContextClass =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext

  if (!AudioContextClass) {
    throw new Error('AudioContext is not supported')
  }

  const context = new AudioContextClass()
  context.resume().catch(() => {})

  try {
    const buffer = await loadSwitchBuffer(WENSITY_SOUND_URL)
    if (!buffer) {
      throw new Error('Failed to load the Wensity keyboard sound')
    }

    const sprite = SWITCH_SPRITES[switchType] ?? SWITCH_SPRITES.linear
    const segment = pickSegment(sprite.down, 'preview')
    const gain = context.createGain()
    gain.gain.value = Math.min(1, volume)
    gain.connect(context.destination)

    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(gain)
    source.start(0, segment[0] / 1000, segment[1] / 1000)

    await new Promise((resolve) => window.setTimeout(resolve, Math.max(180, segment[1])))
  } finally {
    await context.close().catch(() => {})
  }
}
