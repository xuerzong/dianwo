import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, synthesizeStream } from '@/api/client'
import { translate } from '@/services/i18n'

interface PronunciationOptions {
  voice: string
  speed: number
}

interface PlaybackOptions {
  silent?: boolean
}

export const usePronunciation = ({ voice, speed }: PronunciationOptions) => {
  const [loadingText, setLoadingText] = useState<string | null>(null)
  const [playingText, setPlayingText] = useState<string | null>(null)
  const loading = loadingText !== null
  const playing = playingText !== null
  const [error, setError] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const cache = useRef(new Map<string, ArrayBuffer[]>())
  const pending = useRef(new Map<string, Promise<ArrayBuffer[]>>())
  const contextRef = useRef<AudioContext | null>(null)
  const sourcesRef = useRef(new Set<AudioBufferSourceNode>())
  const nextStartRef = useRef(0)
  const playbackIdRef = useRef(0)
  const playGateRef = useRef<Promise<void>>(Promise.resolve())
  const mounted = useRef(true)

  const stopPlayback = useCallback(() => {
    playbackIdRef.current += 1
    sourcesRef.current.forEach((source) => {
      try {
        source.stop()
      } catch {
        // Source may have already ended.
      }
    })
    sourcesRef.current.clear()
    nextStartRef.current = 0
    if (mounted.current) {
      setLoadingText(null)
      setPlayingText(null)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    const chunks = cache.current
    const promises = pending.current
    return () => {
      mounted.current = false
      stopPlayback()
      chunks.clear()
      promises.clear()
      const context = contextRef.current
      contextRef.current = null
      context?.close().catch(() => undefined)
    }
  }, [stopPlayback])

  const ensureAudioContext = useCallback(() => {
    if (contextRef.current) {
      return contextRef.current
    }
    const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (audioSession) {
      audioSession.type = 'playback'
    }
    const AudioContextClass =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextClass) {
      throw new Error(translate('error.playback'))
    }
    const context = new AudioContextClass()
    contextRef.current = context
    return context
  }, [])

  const load = useCallback(
    async (text: string): Promise<ArrayBuffer[]> => {
      const key = `${voice}|${speed}|${text}`
      const existing = cache.current.get(key)
      if (existing) {
        return existing
      }
      const inFlight = pending.current.get(key)
      if (inFlight) {
        return inFlight
      }
      const promise = (async () => {
        const chunks: ArrayBuffer[] = []
        await synthesizeStream({ text, voice, speed }, (chunk) => {
          chunks.push(chunk)
        })
        if (!mounted.current || chunks.length === 0) {
          throw new Error(translate('error.playback'))
        }
        cache.current.set(key, chunks)
        return chunks
      })().finally(() => {
        pending.current.delete(key)
      })
      pending.current.set(key, promise)
      return promise
    },
    [speed, voice]
  )

  const play = useCallback(
    async (text: string, options: PlaybackOptions = {}) => {
      if (!text.trim()) {
        return
      }
      setError(null)
      setErrorCode(null)
      stopPlayback()
      let releaseGate: () => void = () => undefined
      playGateRef.current = new Promise<void>((resolve) => {
        releaseGate = resolve
      })
      const playbackId = playbackIdRef.current
      let started = false
      const markStarted = () => {
        if (started) {
          return
        }
        started = true
        if (mounted.current) {
          setPlayingText(text)
          if (!options.silent) {
            setLoadingText(null)
          }
        }
      }
      if (!options.silent) {
        setLoadingText(text)
      }
      try {
        const key = `${voice}|${speed}|${text}`
        const context = ensureAudioContext()
        await context.resume().catch(() => undefined)
        let scheduleError: unknown = null
        let scheduled = 0
        let scheduleRef = Promise.resolve()
        nextStartRef.current = 0

        const scheduleChunk = (buffer: ArrayBuffer) => {
          scheduleRef = scheduleRef.then(async () => {
            if (scheduleError || !mounted.current || playbackId !== playbackIdRef.current) {
              return
            }
            try {
              const decoded = await context.decodeAudioData(buffer.slice(0))
              if (!mounted.current || playbackId !== playbackIdRef.current) {
                return
              }
              const source = context.createBufferSource()
              source.buffer = decoded
              source.connect(context.destination)
              sourcesRef.current.add(source)
              source.onended = () => {
                sourcesRef.current.delete(source)
                if (
                  mounted.current &&
                  playbackId === playbackIdRef.current &&
                  sourcesRef.current.size === 0
                ) {
                  setPlayingText(null)
                }
              }
              const startAt = Math.max(context.currentTime + 0.03, nextStartRef.current)
              source.start(startAt)
              nextStartRef.current = startAt + decoded.duration
              scheduled += 1
              markStarted()
            } catch (cause) {
              scheduleError = cause
            }
          })
        }

        const finishScheduling = async (buffers: ArrayBuffer[]) => {
          buffers.forEach((buffer) => scheduleChunk(buffer))
          await scheduleRef
          if (!mounted.current || playbackId !== playbackIdRef.current) {
            return false
          }
          if (scheduleError) {
            throw scheduleError
          }
          if (scheduled === 0) {
            throw new Error(translate('error.playback'))
          }
          return true
        }

        const cached = cache.current.get(key)
        if (cached) {
          await finishScheduling(cached)
          return
        }
        const inFlight = pending.current.get(key)
        if (inFlight) {
          const buffers = await inFlight
          if (!mounted.current || playbackId !== playbackIdRef.current) {
            return
          }
          await finishScheduling(buffers)
          return
        }

        const chunks: ArrayBuffer[] = []
        await synthesizeStream({ text, voice, speed }, (chunk) => {
          chunks.push(chunk)
          if (!mounted.current || playbackId !== playbackIdRef.current) {
            return
          }
          scheduleChunk(chunk)
        })
        const completed = await finishScheduling([])
        if (completed && mounted.current && chunks.length > 0) {
          cache.current.set(key, chunks)
        }
      } catch (cause) {
        if (!mounted.current || playbackId !== playbackIdRef.current) {
          return
        }
        const message =
          cause instanceof ApiError
            ? cause.message
            : cause instanceof Error
              ? cause.message
              : translate('error.playback')
        setError(message)
        setErrorCode(cause instanceof ApiError ? (cause.code ?? null) : null)
      } finally {
        if (mounted.current && playbackId === playbackIdRef.current) {
          setLoadingText(null)
        }
        releaseGate()
      }
    },
    [ensureAudioContext, speed, stopPlayback, voice]
  )

  const prefetch = useCallback(
    async (text: string) => {
      if (!text.trim()) {
        return
      }
      try {
        await playGateRef.current
        await load(text)
      } catch {
        // Prefetch failures are silent; the play button shows the real error.
      }
    },
    [load]
  )

  const clearError = useCallback(() => {
    setError(null)
    setErrorCode(null)
  }, [])

  return {
    play,
    prefetch,
    loading,
    playing,
    loadingText,
    playingText,
    error,
    errorCode,
    clearError,
  }
}
