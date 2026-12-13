import type React from 'react'
import NumberFlow from '@number-flow/react'
import s from './index.module.less'

interface ProgressBarProps {
  total: number
  current: number
  color?: string
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ total, current, color = 'primary' }) => {
  const percent = total > 0 ? Math.min(100, (current / total) * 100) : 0

  return (
    <div
      className={s.ProgressBarRoot}
      style={
        {
          '--progress-bar-inner-color': `var(--color-${color}-500)`,
          '--progress-bar-inner-spline-color': `var(--color-${color}-400)`,
        } as React.CSSProperties
      }
    >
      <div className={s.ProgressBar}>
        <div className={s.ProgressBarInner} style={{ width: `${percent}%` }} />
      </div>
      <div className={s.ProgressBarValues}>
        <NumberFlow value={current || 0} animated={true} willChange />
        <span className={s.ProgressBarValuesDivider}>/</span>
        <span>{total || 0}</span>
      </div>
    </div>
  )
}
