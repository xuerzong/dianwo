import type React from 'react'
import { useEffect, useRef } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/base/Button'
import { fullscreenLoader } from '@/components/FullscreenLoader'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

const MIN_BOOT_LOADER_MS = 2000

interface BootScreenProps {
  status: 'connecting' | 'error'
  error?: string | null
  logPath?: string | null
  onRetry?: () => void
}

export const BootScreen: React.FC<BootScreenProps> = ({ status, error, logPath, onRetry }) => {
  const t = useTranslate()
  const failed = status === 'error'
  const startedAtRef = useRef(Date.now())
  const hideTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const clearHideTimer = () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current)
        hideTimerRef.current = null
      }
    }

    if (failed) {
      clearHideTimer()
      fullscreenLoader.hidden()
      return
    }

    clearHideTimer()
    startedAtRef.current = Date.now()
    fullscreenLoader.show({ progress: true, label: t('boot.connectingDesc') })

    const progressStartedAt = Date.now()
    const tick = () => {
      const elapsed = Date.now() - progressStartedAt
      // Ease towards 90%; the bar only completes when the backend is ready.
      const percent = Math.min(90, Math.round(90 * (1 - Math.exp(-elapsed / 9000))))
      fullscreenLoader.progress(percent, 100)
    }
    tick()
    const progressTimer = window.setInterval(tick, 200)

    return () => {
      window.clearInterval(progressTimer)
      fullscreenLoader.progress(100, 100)

      const remaining = Math.max(0, MIN_BOOT_LOADER_MS - (Date.now() - startedAtRef.current))
      if (remaining === 0) {
        fullscreenLoader.hidden()
        return
      }

      // Keep the boot loader visible long enough even when the backend is ready
      // almost instantly, so the app does not flash the loader for a few ms.
      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null
        fullscreenLoader.hidden()
      }, remaining)
    }
  }, [failed, t])

  if (!failed) {
    return null
  }

  return (
    <div className={s.Screen}>
      <div className={s.Card}>
        <div className={s.Icon} data-failed="true">
          <AlertTriangle size={30} strokeWidth={2} />
        </div>

        <h1 className={s.Title}>{t('boot.errorTitle')}</h1>
        {error && <p className={s.Desc}>{error}</p>}
        <p className={s.Hint}>{t('boot.hint')}</p>
        {logPath && <code className={s.LogPath}>{t('boot.logPath', { path: logPath })}</code>}
        {onRetry && (
          <Button variant="primary" onClick={onRetry}>
            <RefreshCw size={16} />
            {t('boot.retry')}
          </Button>
        )}
      </div>
    </div>
  )
}
