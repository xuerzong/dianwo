import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { usePronunciation } from '@/hooks/usePronunciation'

export const usePlayText = () => {
  const { models, settings, refreshModels } = useApp()
  const { openSettings } = useSettingsModal()
  const ttsReady = models?.kokoro.available ?? false
  const {
    play: playText,
    loading,
    playing,
    loadingText,
    playingText,
    error,
    errorCode,
    prefetch: prefetchText,
  } = usePronunciation({
    voice: settings.voice,
    speed: settings.speed,
  })

  useEffect(() => {
    if (!error) {
      return
    }
    if (errorCode === 'tts_unavailable') {
      refreshModels()
      openSettings('models')
      return
    }
    toast.error(error, { id: 'pronunciation-error' })
  }, [error, errorCode, openSettings, refreshModels])

  const play = useCallback(
    (text: string, options?: { silent?: boolean }) => {
      if (!ttsReady) {
        refreshModels()
        openSettings('models')
        return
      }
      playText(text, options)
    },
    [openSettings, playText, refreshModels, ttsReady]
  )

  const prefetch = useCallback(
    async (text: string) => {
      if (!ttsReady) {
        return
      }
      await prefetchText(text)
    },
    [prefetchText, ttsReady]
  )

  return { play, prefetch, loading, playing, loadingText, playingText, ttsReady }
}
