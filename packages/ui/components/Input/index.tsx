import { forwardRef } from 'react'
import type React from 'react'
import { cx } from '../lib/cx'
import type { ComponentSize } from '../lib/size'
import s from './index.module.less'

export type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  size?: ComponentSize
}

const SIZE_CLASS: Record<ComponentSize, string> = {
  xs: s.Xs,
  sm: s.Sm,
  md: s.Md,
  lg: s.Lg,
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, size = 'md', ...props }, ref) => (
    <input
      ref={ref}
      className={cx(s.Input, SIZE_CLASS[size], className)}
      autoCapitalize="none"
      {...props}
    />
  )
)

Input.displayName = 'Input'
