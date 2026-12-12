import { Children, isValidElement } from 'react'
import type React from 'react'
import { CommandSelect } from '@/components/base/CommandSelect'

const EMPTY_VALUE = '__empty__'

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>

export const Select: React.FC<SelectProps> = ({
  className,
  children,
  value,
  onChange,
  disabled,
  id,
  ...props
}) => {
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child) || child.type !== 'option') return []

    const optionProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>
    const rawValue = optionProps.value ?? ''
    return [
      {
        value: rawValue === '' ? EMPTY_VALUE : String(rawValue),
        label: String(optionProps.children ?? ''),
      },
    ]
  })

  const current = value === undefined || value === null ? '' : String(value)

  return (
    <CommandSelect
      id={id}
      className={className}
      value={current === '' ? EMPTY_VALUE : current}
      options={options}
      disabled={disabled}
      ariaLabel={props['aria-label']}
      onValueChange={(next) => {
        const nextValue = next === EMPTY_VALUE ? '' : next
        onChange?.({
          target: { value: nextValue },
          currentTarget: { value: nextValue },
        } as React.ChangeEvent<HTMLSelectElement>)
      }}
    />
  )
}
