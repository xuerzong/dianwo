import type React from 'react'
import { cx } from '@/utils'
import s from './index.module.less'

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

export const Input: React.FC<InputProps> = ({ className, ...props }) => (
  <input className={cx(s.Input, className)} {...props} />
)
