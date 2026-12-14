import type React from 'react'
import { cx } from '../lib/cx'
import s from './index.module.less'

export interface FieldProps {
  label?: React.ReactNode
  labelExtra?: React.ReactNode
  hint?: React.ReactNode
  htmlFor?: string
  className?: string
}

export const Field: React.FC<React.PropsWithChildren<FieldProps>> = ({
  label,
  labelExtra,
  hint,
  htmlFor,
  className,
  children,
}) => (
  <div className={cx(s.Field, className)}>
    {label && (
      <label className={s.Label} htmlFor={htmlFor}>
        <span>{label}</span>
        {labelExtra && <span className={s.Hint}>{labelExtra}</span>}
      </label>
    )}
    {children}
    {hint && <span className={s.Hint}>{hint}</span>}
  </div>
)
