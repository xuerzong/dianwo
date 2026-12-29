import { useCallback, useEffect, useRef } from 'react'
import { api, synthesizeStream } from '@/api/client'
import { translate } from '@/services/i18n'

interface PronunciationCacheOptions {
  voice: string
  speed: number
}

export const usePronunciationCache = ({ voice, speed }: PronunciationCacheOptions) => {
  const chunkCache = useRef(new Map<string, ArrayBuffer[]>())
  const chunkPending = useRef(new Map<string, Promise<ArrayBuffer[]>>())
  const blobCache = useRef(new Map<string, Blob>())
  const blobPending = useRef(new Map<string, Promise<Blob>>())
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    const chunks = chunkCache.current
    const chunkPromises = chunkPending.current
    const blobs = blobCache.current
    const blobPromises = blobPending.current
    return () => {
      mounted.current = false
      chunks.clear()
      chunkPromises.clear()
      blobs.clear()
      blobPromises.clear()
    }
  }, [])

  const cacheKey = useCallback((text: string): string => {
    return `${voice}|${speed}|${text}`
  }, [speed, voice])

  const getCachedChunks = useCallback(
    (text: string): ArrayBuffer[] | undefined => {
      return chunkCache.current.get(cacheKey(text))
    },
    [cacheKey]
  )

  const getPendingChunks = useCallback(
    (text: string): Promise<ArrayBuffer[]> | undefined => {
      return chunkPending.current.get(cacheKey(text))
    },
    [cacheKey]
  )

  const loadChunks = useCallback(
    async (text: string, onChunk?: (chunk: ArrayBuffer) => void): Promise<ArrayBuffer[]> => {
      const key = cacheKey(text)
      const existing = chunkCache.current.get(key)
      if (existing) {
        return existing
      }
      const inFlight = chunkPending.current.get(key)
      if (inFlight) {
        return inFlight
      }
      const promise = (async () => {
        const chunks: ArrayBuffer[] = []
        await synthesizeStream({ text, voice, speed }, (chunk) => {
          chunks.push(chunk)
          if (mounted.current && onChunk) {
            onChunk(chunk)
          }
        })
        if (!mounted.current || chunks.length === 0) {
          throw new Error(translate('error.playback'))
        }
        chunkCache.current.set(key, chunks)
        return chunks
      })().finally(() => {
        chunkPending.current.delete(key)
      })
      chunkPending.current.set(key, promise)
      return promise
    },
    [cacheKey, speed, voice]
  )

  const loadBlob = useCallback(
    async (text: string): Promise<Blob> => {
      const key = cacheKey(text)
      const existing = blobCache.current.get(key)
      if (existing) {
        return existing
      }
      const inFlight = blobPending.current.get(key)
      if (inFlight) {
        return inFlight
      }
      const promise = api
        .synthesize({ text, voice, speed })
        .then((blob) => {
          if (!mounted.current || blob.size === 0) {
            throw new Error(translate('error.playback'))
          }
          blobCache.current.set(key, blob)
          return blob
        })
        .finally(() => {
          blobPending.current.delete(key)
        })
      blobPending.current.set(key, promise)
      return promise
    },
    [cacheKey, speed, voice]
  )

  return {
    getCachedChunks,
    getPendingChunks,
    loadChunks,
    loadBlob,
  }
}
