import type React from 'react'
import { ChevronLeft } from 'lucide-react'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface BackButtonProps {
  onClick: () => void
  disabled?: boolean
  className?: string
}

export const BackButton: React.FC<BackButtonProps> = ({ onClick, disabled = false, className }) => {
  const t = useTranslate()

  return (
    <button
      type="button"
      className={cx(s.BackButton, className)}
      onClick={onClick}
      disabled={disabled}
      title={t('common.back')}
      aria-label={t('common.back')}
    >
      <ChevronLeft aria-hidden="true" />
    </button>
  )
}
