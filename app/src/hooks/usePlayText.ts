import { useEffect } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/context/AppContext'
import { usePronunciation } from '@/hooks/usePronunciation'

export const usePlayText = () => {
  const { models, settings } = useApp()
  const ttsReady = models?.kokoro.available ?? false
  const { play, loading, playing, loadingText, playingText, error, prefetch } =
    usePronunciation({
      voice: settings.voice,
      speed: settings.speed,
    })

  useEffect(() => {
    if (!error) {
      return
    }
    toast.error(error, { id: 'pronunciation-error' })
  }, [error])

  return { play, prefetch, loading, playing, loadingText, playingText, ttsReady }
}
