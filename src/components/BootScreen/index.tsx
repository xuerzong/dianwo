import type React from 'react'
import { AlertTriangle, LoaderCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/base/Button'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

interface BootScreenProps {
  status: 'connecting' | 'error'
  error?: string | null
  logPath?: string | null
  onRetry?: () => void
}

export const BootScreen: React.FC<BootScreenProps> = ({ status, error, logPath, onRetry }) => {
  const t = useTranslate()
  const failed = status === 'error'

  return (
    <div className={s.Screen}>
      <div className={s.Card}>
        <div className={s.Icon} data-failed={failed}>
          {failed ? (
            <AlertTriangle size={30} strokeWidth={2} />
          ) : (
            <LoaderCircle size={30} strokeWidth={2} className={s.Spin} />
          )}
        </div>

        <h1 className={s.Title}>{failed ? t('boot.errorTitle') : t('boot.connectingTitle')}</h1>
        <p className={s.Desc}>{failed ? error || t('boot.hint') : t('boot.connectingDesc')}</p>

        {failed && (
          <>
            <p className={s.Hint}>{t('boot.hint')}</p>
            {logPath && <code className={s.LogPath}>{t('boot.logPath', { path: logPath })}</code>}
            {onRetry && (
              <Button variant="primary" onClick={onRetry}>
                <RefreshCw size={16} />
                {t('boot.retry')}
              </Button>
            )}
          </>
        )}

        {!failed && (
          <div className={s.Dots} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        )}
      </div>
    </div>
  )
}
