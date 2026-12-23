import type React from 'react'
import { cx } from '../lib/cx'
import s from './index.module.less'

export interface SpinnerProps {
  className?: string
}

export const Spinner: React.FC<SpinnerProps> = ({ className }) => {
  return <span className={cx(s.Spinner, className)} role="status" aria-label="加载中" />
}
