import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'

const TTS_MISSING_TOAST_ID = 'tts-missing'

export const useTtsMissingToast = (): void => {
  const t = useTranslate()
  const { models, modelsLoading } = useApp()
  const { openSettings } = useSettingsModal()
  const ttsReady = models?.kokoro.available ?? false
  const openSettingsRef = useRef(openSettings)
  const shownRef = useRef(false)

  useEffect(() => {
    openSettingsRef.current = openSettings
  }, [openSettings])

  useEffect(() => {
    if (ttsReady) {
      shownRef.current = false
      toast.dismiss(TTS_MISSING_TOAST_ID)
      return
    }
    if (modelsLoading || shownRef.current) {
      return
    }
    shownRef.current = true
    toast.warning(t('practice.ttsMissing'), {
      id: TTS_MISSING_TOAST_ID,
      duration: Infinity,
      closeButton: true,
      action: {
        label: t('library.goModels'),
        onClick: () => {
          toast.dismiss(TTS_MISSING_TOAST_ID)
          openSettingsRef.current('models')
        },
      },
    })
  }, [modelsLoading, t, ttsReady])

  useEffect(() => {
    return () => {
      toast.dismiss(TTS_MISSING_TOAST_ID)
    }
  }, [])
}
