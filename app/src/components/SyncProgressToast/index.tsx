import type React from 'react'
import { RefreshCw } from 'lucide-react'
import { useSync } from '@/context/SyncContext'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export const SyncProgressToast: React.FC = () => {
  const t = useTranslate()
  const { syncing, showProgress, progress } = useSync()
  if (!syncing || !showProgress) {
    return null
  }
  const percent = Math.max(0, Math.min(100, progress?.percent ?? 0))
  let detail = t('nav.syncProgressDetail', {
    processed: progress?.processed ?? 0,
    total: progress?.total ?? 0,
  })
  if (progress?.stage === 'preparing') {
    detail = t('nav.syncPreparing')
  } else if (progress?.stage === 'done') {
    detail = t('nav.syncProgressDone')
  }
  return (
    <div className={s.Toast} role="status" aria-live="polite">
      <div className={s.Head}>
        <RefreshCw className={s.Icon} />
        <span className={s.Title}>{t('nav.syncing')}</span>
        <strong className={s.Percent}>{percent}%</strong>
      </div>
      <div className={s.Track}>
        <div className={s.Fill} style={{ width: `${percent}%` }} />
      </div>
      <span className={s.Detail}>{detail}</span>
    </div>
  )
}
