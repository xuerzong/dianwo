import type React from 'react'
import { Settings2Icon, XIcon } from 'lucide-react'
import { ProgressBar } from '@/components/ProgressBar'
import { useSettingsModal } from '@/context/SettingsModalContext'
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
  const { openSettings } = useSettingsModal()

  return (
    <div className={cx(s.TopBar, className)}>
      <XIcon className={s.Icon} onClick={onClose} />
      <div className={s.ProgressBarWrapper}>
        <ProgressBar color={color} current={current} total={total} />
      </div>
      <Settings2Icon className={s.Icon} onClick={() => openSettings('appearance')} />
    </div>
  )
}
