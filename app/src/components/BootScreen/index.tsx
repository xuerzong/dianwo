import type React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@dianwo.co/ui'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

interface BootScreenProps {
  status: 'connecting' | 'models' | 'error'
  error?: string | null
  logPath?: string | null
  onRetry?: () => void
  retryLabel?: string
}

export const BootScreen: React.FC<BootScreenProps> = ({
  status,
  error,
  logPath,
  onRetry,
  retryLabel,
}) => {
  const t = useTranslate()
  const failed = status === 'error'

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
