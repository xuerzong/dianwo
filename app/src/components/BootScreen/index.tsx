import type React from 'react'
import { useEffect, useRef } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@dianwo.co/ui'
import { fullscreenLoader } from '@/components/FullscreenLoader'
import dayjs from '@/lib/dayjs'
import { useTranslate } from '@/services/i18n'
import type { DownloadStatus } from '@/types'
import s from './index.module.less'

const MIN_BOOT_LOADER_MS = 2000

interface BootScreenProps {
  status: 'connecting' | 'models' | 'error'
  error?: string | null
  logPath?: string | null
  onRetry?: () => void
  retryLabel?: string
  download?: DownloadStatus | null
}

export const BootScreen: React.FC<BootScreenProps> = ({
  status,
  error,
  logPath,
  onRetry,
  retryLabel,
  download,
}) => {
  const t = useTranslate()
  const failed = status === 'error'
  const startedAtRef = useRef(dayjs().valueOf())
  const hideTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      const remaining = Math.max(0, MIN_BOOT_LOADER_MS - (dayjs().valueOf() - startedAtRef.current))
      fullscreenLoader.progress(100, 100)
      if (remaining === 0) {
        fullscreenLoader.hidden()
        return
      }
      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null
        fullscreenLoader.hidden()
      }, remaining)
    }
  }, [])

  useEffect(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }

    if (failed) {
      fullscreenLoader.hidden()
      return
    }

    if (status === 'connecting') {
      fullscreenLoader.show({ progress: true, label: t('boot.connectingDesc') })
      const progressStartedAt = dayjs().valueOf()
      const tick = () => {
        const elapsed = dayjs().valueOf() - progressStartedAt
        const percent = Math.min(90, Math.round(90 * (1 - Math.exp(-elapsed / 9000))))
        fullscreenLoader.progress(percent, 100)
      }
      tick()
      const progressTimer = window.setInterval(tick, 200)
      return () => {
        window.clearInterval(progressTimer)
      }
    }

    fullscreenLoader.show({ progress: true, label: t('boot.preparingModels') })
  }, [failed, status, t])

  useEffect(() => {
    if (status !== 'models') {
      return
    }
    if (!download) {
      fullscreenLoader.progress(0, 0)
      fullscreenLoader.setLabel(t('boot.preparingModels'))
      return
    }
    const done = download.downloaded ?? 0
    const total = download.total ?? 0
    fullscreenLoader.progress(done, total)
    if (!download.stage) {
      fullscreenLoader.setLabel(t('boot.downloadingModels'))
      return
    }
    const percent =
      download.percent ??
      (total > 0 ? Math.round(Math.min(100, (done / total) * 100)) : null)
    if (percent !== null) {
      fullscreenLoader.setLabel(
        t('boot.downloadProgress', { stage: download.stage, percent: Math.round(percent) })
      )
    } else {
      fullscreenLoader.setLabel(download.stage)
    }
  }, [download, status, t])

  if (!failed) {
    return null
  }

  return (
    <div className={s.Screen}>
      <div className={s.Card}>
        <div className={s.Icon} data-failed="true">
          <AlertTriangle strokeWidth={2} />
        </div>

        <h1 className={s.Title}>{t('boot.errorTitle')}</h1>
        {error && <p className={s.Desc}>{error}</p>}
        <p className={s.Hint}>{t('boot.hint')}</p>
        {logPath && <code className={s.LogPath}>{t('boot.logPath', { path: logPath })}</code>}
        {onRetry && (
          <Button variant="primary" onClick={() => onRetry()}>
            <RefreshCw />
            {retryLabel ?? t('boot.retry')}
          </Button>
        )}
      </div>
    </div>
  )
}
