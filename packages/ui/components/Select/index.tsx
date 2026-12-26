import { Children, isValidElement } from 'react'
import type React from 'react'
import type { ComponentSize } from '../lib/size'
import { CommandSelect } from '../CommandSelect'

const EMPTY_VALUE = '__empty__'

const childrenToText = (children: React.ReactNode): string => {
  return Children.toArray(children)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') {
        return String(child)
      }
      if (isValidElement(child)) {
        return childrenToText((child.props as { children?: React.ReactNode }).children)
      }
      return ''
    })
    .join('')
}

export type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
  size?: ComponentSize
}

export const Select: React.FC<SelectProps> = ({
  className,
  children,
  value,
  onChange,
  disabled,
  id,
  size,
  ...props
}) => {
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child) || child.type !== 'option') {
      return []
    }

    const optionProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>
    const rawValue = optionProps.value ?? ''
    const label = childrenToText(optionProps.children)
    return [
      {
        value: rawValue === '' ? EMPTY_VALUE : String(rawValue),
        label: optionProps.style ? <span style={optionProps.style}>{label}</span> : label,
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
      size={size}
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
