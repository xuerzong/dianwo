import React, { useId } from 'react'
import { Check } from 'lucide-react'
import { Checkbox as RadixCheckbox } from 'radix-ui'
import { cx } from '../lib/cx'
import s from './index.module.less'

export interface CheckboxProps
  extends Omit<
    React.ComponentPropsWithoutRef<typeof RadixCheckbox.Root>,
    'className' | 'onCheckedChange'
  > {
  className?: string
  onCheckedChange?: (checked: boolean) => void
}

export const Checkbox: React.FC<React.PropsWithChildren<CheckboxProps>> = ({
  className,
  id,
  onCheckedChange,
  children,
  ...props
}) => {
  const generatedId = useId()
  const checkboxId = id ?? generatedId

  return (
    <label className={cx(s.Root, className)} htmlFor={checkboxId}>
      <RadixCheckbox.Root
        id={checkboxId}
        className={s.Box}
        onCheckedChange={(checked) => onCheckedChange?.(checked === true)}
        {...props}
      >
        <RadixCheckbox.Indicator className={s.Indicator}>
          <Check strokeWidth={3} />
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      {children}
    </label>
  )
}
