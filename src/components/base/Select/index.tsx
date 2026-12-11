import type React from 'react'
import { cx } from '@/utils'
import s from './index.module.less'

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>

export const Select: React.FC<SelectProps> = ({ className, children, ...props }) => (
  <select className={cx(s.Select, className)} {...props}>
    {children}
  </select>
)
