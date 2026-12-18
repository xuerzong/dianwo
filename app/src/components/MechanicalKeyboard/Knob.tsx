import React, { memo, useEffect, useRef } from 'react'
import {
  KNOB_DEGREES,
  KNOB_RECT,
  KEY_HEIGHT,
  VOLUME_STEPS,
  clamp,
  luminance,
  shade,
} from './constants'
import { useMechanicalKeyboard } from './context'
import s from './index.module.less'

interface KnobProps {
  value: number
  onChange: (value: number) => void
  disabled: boolean
}

const TICKS = 56
const DEAD_ZONE = 4
const KNOB_TOP_OFFSET = KEY_HEIGHT / 2 - 2.5
const KNOB_RADIUS = KNOB_RECT.w / 2 - 4
const KNOB_LIFT = 3.2

export const Knob: React.FC<KnobProps> = memo(({ value, onChange, disabled }) => {
  const { ids, theme } = useMechanicalKeyboard()
  const ref = useRef<SVGGElement>(null)
  const topRef = useRef<SVGCircleElement>(null)
  const dragRef = useRef<{
    cx: number
    cy: number
    angle: number | null
    value: number
  } | null>(null)
  const valueRef = useRef(value)
  const onChangeRef = useRef(onChange)

  valueRef.current = value
  onChangeRef.current = onChange

  const darkCase = luminance(theme.case.bottom) < 0.4
  const centerX = KNOB_RECT.x + KNOB_RECT.w / 2
  const centerY = KNOB_RECT.y + KNOB_TOP_OFFSET
  const angle = -135 + clamp(value) * KNOB_DEGREES
  const step = 1 / VOLUME_STEPS
  const accent = theme.variants.accent.bg

  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()

      const delta = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1
      const amount = (event.deltaY || -event.deltaX) * delta
      const next = clamp(valueRef.current - Math.max(-40, Math.min(40, amount)) * 0.0025)

      onChangeRef.current(next)
    }

    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [])

  const handlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    if (disabled) {
      return
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return
    }

    event.preventDefault()

    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // ignore
    }

    const rect = (topRef.current ?? event.currentTarget).getBoundingClientRect()
    dragRef.current = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      angle: null,
      value: valueRef.current,
    }
  }

  const handlePointerMove = (event: React.PointerEvent<SVGGElement>) => {
    const drag = dragRef.current
    if (!drag) {
      return
    }

    const dx = event.clientX - drag.cx
    const dy = event.clientY - drag.cy
    if (Math.hypot(dx, dy) < DEAD_ZONE) {
      drag.angle = null
      return
    }

    const nextAngle = (Math.atan2(dx, -dy) * 180) / Math.PI
    if (drag.angle !== null) {
      let delta = nextAngle - drag.angle
      if (delta > 180) {
        delta -= 360
      }
      if (delta < -180) {
        delta += 360
      }
      drag.value = clamp(drag.value + delta / KNOB_DEGREES)
      onChange(drag.value)
    }

    drag.angle = nextAngle
  }

  const handlePointerUp = () => {
    dragRef.current = null
  }

  const handleKeyDown = (event: React.KeyboardEvent<SVGGElement>) => {
    if (disabled) {
      return
    }

    let next: number | null = null
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      next = value + step
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      next = value - step
    } else if (event.key === 'Home') {
      next = 0
    } else if (event.key === 'End') {
      next = 1
    }

    if (next === null) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    onChange(clamp(next))
  }

  const tickPath = Array.from({ length: TICKS }, (_, index) => {
    const tickAngle = (index / TICKS) * Math.PI * 2
    const sin = Math.sin(tickAngle)
    const cos = Math.cos(tickAngle)
    const inner = KNOB_RADIUS - 3.4
    const outer = KNOB_RADIUS - 0.5

    return `M${centerX + sin * inner},${centerY - cos * inner}L${
      centerX + sin * outer
    },${centerY - cos * outer}`
  }).join('')

  const radians = (angle * Math.PI) / 180
  const notchStart = {
    x: centerX + Math.sin(radians) * (KNOB_RADIUS - 12.5),
    y: centerY - Math.cos(radians) * (KNOB_RADIUS - 12.5),
  }
  const notchEnd = {
    x: centerX + Math.sin(radians) * (KNOB_RADIUS - 6.5),
    y: centerY - Math.cos(radians) * (KNOB_RADIUS - 6.5),
  }

  return (
    <g
      aria-label="Volume"
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(value * 100)}
      aria-valuetext={`${Math.round(value * 100)}%`}
      className={s.Knob}
      onKeyDown={handleKeyDown}
      onLostPointerCapture={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      ref={ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
    >
      <defs>
        <linearGradient id={`${ids}-knob-barrel`} x1="0" x2="1" y1="0" y2="0">
          <stop offset={0} stopColor={shade(theme.case.frontBottom, darkCase ? 0.1 : -0.05)} />
          <stop offset={0.35} stopColor={shade(theme.case.frontTop, darkCase ? 0.12 : 0.1)} />
          <stop offset={1} stopColor={shade(theme.case.frontBottom, darkCase ? -0.1 : -0.18)} />
        </linearGradient>
        <linearGradient id={`${ids}-knob-top`} x1="0.2" x2="0.8" y1="0" y2="1">
          <stop offset={0} stopColor={shade(theme.case.top, darkCase ? 0.12 : 0.4)} />
          <stop offset={1} stopColor={shade(theme.case.bottom, darkCase ? -0.05 : -0.06)} />
        </linearGradient>
        <radialGradient cx="0.3" cy="0.22" id={`${ids}-knob-sheen`} r="0.75">
          <stop offset={0} stopColor="#fff" stopOpacity={darkCase ? 0.14 : 0.55} />
          <stop offset={1} stopColor="#fff" stopOpacity={0} />
        </radialGradient>
      </defs>

      <circle
        cx={centerX}
        cy={centerY + KNOB_LIFT + 1.4}
        fill={`rgba(${theme.case.shadowRgb}, ${darkCase ? 0.9 : 0.4})`}
        filter={`url(#${ids}-ao)`}
        r={KNOB_RADIUS}
      />
      <circle
        cx={centerX}
        cy={centerY + KNOB_LIFT}
        fill={`url(#${ids}-knob-barrel)`}
        r={KNOB_RADIUS}
      />
      <circle
        cx={centerX}
        cy={centerY}
        fill={`url(#${ids}-knob-top)`}
        r={KNOB_RADIUS}
        ref={topRef}
      />
      <path
        d={tickPath}
        stroke={darkCase ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.2)'}
        strokeLinecap="round"
        strokeWidth={0.7}
        transform={`rotate(${angle} ${centerX} ${centerY})`}
      />
      <circle
        cx={centerX}
        cy={centerY}
        fill="none"
        r={KNOB_RADIUS - 4}
        stroke={darkCase ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.14)'}
        strokeWidth={0.8}
      />
      <circle
        cx={centerX}
        cy={centerY + 0.6}
        fill="none"
        r={KNOB_RADIUS - 4.6}
        stroke="#fff"
        strokeOpacity={darkCase ? 0.1 : 0.7}
        strokeWidth={0.6}
      />
      {[3, 5.5, 8, 10.5, 13, 15.5].map((radius) =>
        radius < KNOB_RADIUS - 5 ? (
          <circle
            cx={centerX}
            cy={centerY}
            fill="none"
            key={radius}
            r={radius}
            stroke={darkCase ? '#fff' : '#000'}
            strokeOpacity={0.035}
            strokeWidth={0.5}
          />
        ) : null
      )}
      <circle cx={centerX} cy={centerY} fill={`url(#${ids}-knob-sheen)`} r={KNOB_RADIUS} />
      <line
        stroke={accent}
        strokeLinecap="round"
        strokeWidth={2.4}
        x1={notchStart.x}
        x2={notchEnd.x}
        y1={notchStart.y}
        y2={notchEnd.y}
      />
      <circle
        className={s.FocusRing}
        cx={centerX}
        cy={centerY + KNOB_LIFT / 2}
        fill="none"
        r={KNOB_RADIUS + 3}
        stroke={theme.case.led}
        strokeWidth={1.5}
      />
      <circle cx={centerX} cy={centerY + KNOB_LIFT / 2} fill="transparent" r={KNOB_RADIUS + 2} />
    </g>
  )
})

Knob.displayName = 'Knob'
