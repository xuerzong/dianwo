import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { translate } from '@/services/i18n'

interface PronunciationOptions {
  voice: string
  speed: number
}

interface PlaybackOptions {
  silent?: boolean
}

export const AUDIO_PREFETCH_BATCH_SIZE = 5

export const usePronunciation = ({ voice, speed }: PronunciationOptions) => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cache = useRef(new Map<string, string>())
  const pending = useRef(new Map<string, Promise<string>>())
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    const urls = cache.current
    const promises = pending.current
    return () => {
      mounted.current = false
      audioRef.current?.pause()
      audioRef.current = null
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
      promises.clear()
    }
  }, [])

  const load = useCallback(
    async (text: string) => {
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
        const blob = await api.synthesize({ text, voice, speed })
        const url = URL.createObjectURL(blob)
        cache.current.set(key, url)
        return url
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
      if (!options.silent) {
        setLoading(true)
      }
      try {
        const url = await load(text)
        if (!mounted.current) {
          return
        }
        const audio = audioRef.current ?? new Audio()
        audioRef.current = audio
        audio.pause()
        audio.src = url
        audio.currentTime = 0
        await audio.play()
      } catch (cause) {
        if (!mounted.current) {
          return
        }
        const message =
          cause instanceof ApiError
            ? cause.message
            : cause instanceof Error
              ? cause.message
              : translate('error.playback')
        setError(message)
      } finally {
        if (mounted.current && !options.silent) {
          setLoading(false)
        }
      }
    },
    [load]
  )

  const prefetch = useCallback(
    async (text: string) => {
      if (!text.trim()) {
        return
      }
      try {
        await load(text)
      } catch {
        // Prefetch failures are silent; the play button shows the real error.
      }
    },
    [load]
  )

  const clearError = useCallback(() => setError(null), [])

  return { play, prefetch, loading, error, clearError }
}
