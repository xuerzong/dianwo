import type React from 'react'
import { forwardRef } from 'react'
import { Slot } from 'radix-ui'
import { cx } from '../lib/cx'
import type { ComponentSize } from '../lib/size'
import { Spinner } from '../Spinner'
import s from './index.module.less'

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger'
type ButtonSize = ComponentSize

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
  asChild?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      icon = false,
      block = false,
      loading = false,
      asChild = false,
      className,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const Comp = asChild ? Slot.Root : 'button'

    return (
      <Comp
        ref={ref}
        className={cx(
          s.Button,
          VARIANT_CLASS[variant],
          size === 'xs' && s.Xs,
          size === 'sm' && s.Sm,
          size === 'lg' && s.Lg,
          icon && s.Icon,
          block && s.Block,
          className
        )}
        disabled={disabled || loading}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Spinner />}
            {children}
          </>
        )}
      </Comp>
    )
  }
)

Button.displayName = 'Button'
