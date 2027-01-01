import { Button } from '@dianwo.co/ui/components'
import type React from 'react'
import { useMemo } from 'react'
import type { RectSnapshot } from '../../shared'
import { BRAND_MARK_PATH } from '../BrandMark'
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
    const width = 34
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
      aria-label="加入 Dianwo"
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
      <svg className={s.Icon} viewBox="48 72 144 116" aria-hidden="true">
        <path d={BRAND_MARK_PATH} fill="currentColor" />
      </svg>
    </Button>
  )
}

export default Trigger
