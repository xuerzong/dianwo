import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/api/client'
import { usePronunciationCache } from '@/hooks/usePronunciationCache'
import { translate } from '@/services/i18n'
import { isIosDevice } from '@/utils'
import { createSilentWavBlob } from '@/utils/wav'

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
  const { getCachedChunks, getPendingChunks, loadChunks, loadBlob } = usePronunciationCache({
    voice,
    speed,
  })
  const contextRef = useRef<AudioContext | null>(null)
  const sourcesRef = useRef(new Set<AudioBufferSourceNode>())
  const nextStartRef = useRef(0)
  const playbackIdRef = useRef(0)
  const playGateRef = useRef<Promise<void>>(Promise.resolve())
  const mounted = useRef(true)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const unlockUrlRef = useRef<string | null>(null)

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
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.pause()
    }
    const audioUrl = audioUrlRef.current
    audioUrlRef.current = null
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl)
    }
    if (mounted.current) {
      setLoadingText(null)
      setPlayingText(null)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      stopPlayback()
      const unlockUrl = unlockUrlRef.current
      unlockUrlRef.current = null
      if (unlockUrl) {
        URL.revokeObjectURL(unlockUrl)
      }
      audioRef.current = null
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

  const ensureIosAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio()
      audio.preload = 'auto'
      audio.setAttribute('playsinline', '')
      audioRef.current = audio
    }
    if (!unlockUrlRef.current) {
      unlockUrlRef.current = URL.createObjectURL(createSilentWavBlob())
    }
    return audioRef.current
  }, [])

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
        if (isIosDevice()) {
          const audio = ensureIosAudio()
          const unlockUrl = unlockUrlRef.current
          if (unlockUrl) {
            audio.loop = true
            audio.src = unlockUrl
            audio.play().catch(() => undefined)
          }
          const blob = await loadBlob(text)
          if (!mounted.current || playbackId !== playbackIdRef.current) {
            return
          }
          const audioUrl = URL.createObjectURL(blob)
          audioUrlRef.current = audioUrl
          audio.loop = false
          audio.onended = () => {
            if (mounted.current && playbackId === playbackIdRef.current) {
              setPlayingText(null)
            }
          }
          audio.src = audioUrl
          await audio.play()
          markStarted()
          return
        }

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

        const cached = getCachedChunks(text)
        if (cached) {
          await finishScheduling(cached)
          return
        }
        const inFlight = getPendingChunks(text)
        if (inFlight) {
          const buffers = await inFlight
          if (!mounted.current || playbackId !== playbackIdRef.current) {
            return
          }
          await finishScheduling(buffers)
          return
        }

        await loadChunks(text, (chunk) => {
          if (!mounted.current || playbackId !== playbackIdRef.current) {
            return
          }
          scheduleChunk(chunk)
        })
        await finishScheduling([])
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
    [
      ensureAudioContext,
      ensureIosAudio,
      getCachedChunks,
      getPendingChunks,
      loadBlob,
      loadChunks,
      stopPlayback,
    ]
  )

  const prefetch = useCallback(
    async (text: string) => {
      if (!text.trim()) {
        return
      }
      try {
        await playGateRef.current
        if (isIosDevice()) {
          await loadBlob(text)
        } else {
          await loadChunks(text)
        }
      } catch {
        // Prefetch failures are silent; the play button shows the real error.
      }
    },
    [loadBlob, loadChunks]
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
