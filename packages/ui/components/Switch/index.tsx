import React, { useId } from 'react'
import { Switch as RadixSwitch } from 'radix-ui'
import { cx } from '../lib/cx'
import s from './index.module.less'

type SwitchVariant = 'default' | 'gradient'

const VARIANT_CLASS: Record<SwitchVariant, string | undefined> = {
  default: undefined,
  gradient: s.Gradient,
}

export interface SwitchProps extends Omit<
  React.ComponentPropsWithoutRef<typeof RadixSwitch.Root>,
  'className' | 'onCheckedChange'
> {
  className?: string
  variant?: SwitchVariant
  onCheckedChange?: (checked: boolean) => void
}

export const Switch: React.FC<React.PropsWithChildren<SwitchProps>> = ({
  className,
  variant = 'default',
  id,
  onCheckedChange,
  children,
  ...props
}) => {
  const generatedId = useId()
  const switchId = id ?? generatedId

  return (
    <label className={cx(s.Root, className)} htmlFor={switchId}>
      <RadixSwitch.Root
        id={switchId}
        className={cx(s.Switch, VARIANT_CLASS[variant])}
        onCheckedChange={(checked) => onCheckedChange?.(checked === true)}
        {...props}
      >
        <RadixSwitch.Thumb className={s.Thumb} />
      </RadixSwitch.Root>
      {children}
    </label>
  )
}
