import { Button } from '@dianwo.co/ui'
import type React from 'react'
import { useMemo } from 'react'
import type { RectSnapshot } from '../../shared'
import s from './index.module.less'

interface TriggerProps {
  rect: RectSnapshot
  onClick: () => void
}

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(Math.max(value, min), max)
}

const Trigger: React.FC<TriggerProps> = ({ rect, onClick }) => {
  const position = useMemo(() => {
    const width = 132
    const left = clamp(rect.left + rect.width / 2 - width / 2, 8, window.innerWidth - width - 8)
    const belowTop = rect.bottom + 8
    const top = belowTop + 34 <= window.innerHeight - 8 ? belowTop : Math.max(8, rect.top - 42)
    return { left, top }
  }, [rect])

  return (
    <Button
      type="button"
      variant="primary"
      size="sm"
      className={s.Trigger}
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      onMouseDown={(event) => {
        event.preventDefault()
      }}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClick()
      }}
    >
      <span className={s.Logo}>
        <svg
          className={s.Icon}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      </span>
      <span>加入 Dianwo</span>
    </Button>
  )
}

export default Trigger
