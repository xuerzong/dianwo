'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { findGuideTarget } from '@/guide-runtime/actions'
import type { GuideMarkTarget } from '@/guide-runtime/scenes'
import s from './index.module.less'

interface GuideMarksProps {
  marks: GuideMarkTarget[]
  root: HTMLElement | null
  stage: HTMLElement | null
}

interface MarkBox {
  n: number
  top: number
  left: number
  width: number
  height: number
}

const GuideMarks: React.FC<GuideMarksProps> = ({ marks, root, stage }) => {
  const [boxes, setBoxes] = useState<MarkBox[]>([])

  useEffect(() => {
    const update = () => {
      if (!root || !stage) {
        setBoxes([])
        return
      }
      const stageRect = stage.getBoundingClientRect()
      const scale = stageRect.width > 0 ? stageRect.width / stage.offsetWidth : 1
      const next = marks.flatMap((mark) => {
        const target = findGuideTarget(mark, root)
        if (!target) {
          return []
        }
        const rect = target.getBoundingClientRect()
        return [
          {
            n: mark.n,
            top: (rect.top - stageRect.top) / scale,
            left: (rect.left - stageRect.left) / scale,
            width: rect.width / scale,
            height: rect.height / scale,
          },
        ]
      })
      setBoxes(next)
    }

    update()
    const timer = window.setInterval(update, 400)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [marks, root, stage])

  return (
    <div className={s.Layer}>
      {boxes.map((box) => (
        <div
          key={box.n}
          className={s.Mark}
          style={{
            top: `${box.top}px`,
            left: `${box.left}px`,
            width: `${box.width}px`,
            height: `${box.height}px`,
          }}
        >
          <span className={s.Badge}>{box.n}</span>
        </div>
      ))}
    </div>
  )
}

export default GuideMarks
