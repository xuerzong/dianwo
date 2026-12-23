import type React from 'react'
import { useEffect } from 'react'
import { check } from '@tauri-apps/plugin-updater'
import { toast } from 'sonner'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import { isMobile } from '@/utils'

export const UpdateChecker: React.FC = () => {
  const { settings } = useApp()
  const { openSettings } = useSettingsModal()
  const t = useTranslate()

  useEffect(() => {
    if (!settings.autoCheckUpdates || isMobile()) {
      return
    }

    let cancelled = false
    const timer = window.setTimeout(() => {
      check({ timeout: 20000 })
        .then((update) => {
          if (cancelled || !update) {
            return
          }
          toast(t('updates.available', { version: update.version }), {
            id: 'update-available',
            description: t('updates.availableToastDesc', { version: update.version }),
            duration: 12000,
            action: {
              label: t('updates.view'),
              onClick: () => openSettings('updates'),
            },
          })
          update.close().catch(() => {})
        })
        .catch(() => {
          // Startup checks are best-effort. Errors are shown in Settings.
        })
    }, 2500)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [openSettings, settings.autoCheckUpdates, t])

  return null
}
