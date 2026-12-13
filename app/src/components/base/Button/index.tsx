import type React from 'react'
import { forwardRef } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cx } from '@/utils'
import s from './index.module.less'

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: s.Primary,
  secondary: s.Secondary,
  soft: s.Soft,
  ghost: s.Ghost,
  danger: s.Danger,
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: boolean
  block?: boolean
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      icon = false,
      block = false,
      loading = false,
      className,
      children,
      disabled,
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      className={cx(
        s.Button,
        VARIANT_CLASS[variant],
        size === 'sm' && s.Sm,
        size === 'lg' && s.Lg,
        icon && s.Icon,
        block && s.Block,
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <LoaderCircle className={s.Spinner} size={16} />}
      {children}
    </button>
  ),
)

Button.displayName = 'Button'
