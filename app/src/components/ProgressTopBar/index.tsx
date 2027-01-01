import type React from 'react'
import { Settings2Icon, XIcon } from 'lucide-react'
import { ProgressBar } from '@/components/ProgressBar'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface ProgressTopBarProps {
  current: number
  total: number
  onClose: () => void
  color?: string
  className?: string
}

export const ProgressTopBar: React.FC<ProgressTopBarProps> = ({
  current,
  total,
  onClose,
  color = 'green',
  className,
}) => {
  const t = useTranslate()
  const { openSettings } = useSettingsModal()

  return (
    <div className={cx(s.TopBar, className)}>
      <button
        type="button"
        className={s.IconButton}
        aria-label={t('common.close')}
        onClick={onClose}
      >
        <XIcon className={s.Icon} />
      </button>
      <div className={s.ProgressBarWrapper}>
        <ProgressBar color={color} current={current} total={total} />
      </div>
      <button
        type="button"
        className={s.IconButton}
        aria-label={t('nav.settings')}
        onClick={() => openSettings('appearance')}
      >
        <Settings2Icon className={s.Icon} />
      </button>
    </div>
  )
}
