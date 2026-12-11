import type React from 'react'
import { cx } from '@/utils'
import s from './index.module.less'

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>

export const Textarea: React.FC<TextareaProps> = ({ className, ...props }) => (
  <textarea className={cx(s.Textarea, className)} {...props} />
)
