import type React from 'react'
import { cx } from '@/utils'
import s from './index.module.less'

const VARIANT_CLASS = {
  soft: s.Soft,
  outline: s.Outline,
  plain: s.Plain,
} as const

const SIZE_CLASS = {
  sm: s.Sm,
  md: s.Md,
} as const

interface LabeledPillProps {
  label: React.ReactNode
  variant?: keyof typeof VARIANT_CLASS
  size?: keyof typeof SIZE_CLASS
  className?: string
}

export const LabeledPill: React.FC<React.PropsWithChildren<LabeledPillProps>> = ({
  label,
  variant = 'soft',
  size = 'md',
  className,
  children,
}) => {
  return (
    <span className={cx(s.Pill, VARIANT_CLASS[variant], SIZE_CLASS[size], className)}>
      <span className={s.Label}>{label}</span>
      {children}
    </span>
  )
}
