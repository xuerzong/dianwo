import { useEffect } from 'react'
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

  useEffect(() => {
    if (ttsReady) {
      toast.dismiss(TTS_MISSING_TOAST_ID)
      return
    }
    if (modelsLoading) {
      return
    }
    toast.warning(t('practice.ttsMissing'), {
      id: TTS_MISSING_TOAST_ID,
      duration: Infinity,
      closeButton: true,
      action: {
        label: t('library.goModels'),
        onClick: () => {
          toast.dismiss(TTS_MISSING_TOAST_ID)
          openSettings('models')
        },
      },
    })
  }, [modelsLoading, openSettings, t, ttsReady])

  useEffect(() => {
    return () => {
      toast.dismiss(TTS_MISSING_TOAST_ID)
    }
  }, [])
}
