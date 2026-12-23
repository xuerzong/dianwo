import React, { useId } from 'react'
import { Switch as RadixSwitch } from 'radix-ui'
import { cx } from '../lib/cx'
import s from './index.module.less'

export interface SwitchProps extends Omit<
  React.ComponentPropsWithoutRef<typeof RadixSwitch.Root>,
  'className' | 'onCheckedChange'
> {
  className?: string
  onCheckedChange?: (checked: boolean) => void
}

export const Switch: React.FC<React.PropsWithChildren<SwitchProps>> = ({
  className,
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
        className={s.Switch}
        onCheckedChange={(checked) => onCheckedChange?.(checked === true)}
        {...props}
      >
        <RadixSwitch.Thumb className={s.Thumb} />
      </RadixSwitch.Root>
      {children}
    </label>
  )
}
