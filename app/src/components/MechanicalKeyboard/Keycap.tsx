import React, { memo } from 'react'
import {
  CAPS_LOCK_STATE,
  KEY_FACE,
  KEY_PRESS_SCALE,
  KEY_RADIUS,
  getKeyGeometry,
  getKeyVariantName,
  luminance,
  shade,
  type KeyLegend as KeyLegendData,
  type PlacedKey,
} from './constants'
import { useKeyState, useMechanicalKeyboard } from './context'
import s from './index.module.less'

const legendStyle: React.CSSProperties = {
  fontFamily: 'inherit',
  fontWeight: 'bold',
  letterSpacing: '0.01em',
}

const CORNER = 6

interface KeyLegendProps {
  face: { x: number; y: number; w: number; h: number }
  legend: KeyLegendData
}

const KeyLegend: React.FC<KeyLegendProps> = ({ face, legend }) => {
  const centerX = face.x + face.w / 2
  const centerY = face.y + face.h / 2

  switch (legend.kind) {
    case 'char':
      return legend.shift ? (
        <>
          <text
            style={legendStyle}
            dominantBaseline="central"
            fontSize={10}
            textAnchor="middle"
            x={centerX}
            y={face.y + face.h * 0.3}
          >
            {legend.shift}
          </text>
          <text
            style={legendStyle}
            dominantBaseline="central"
            fontSize={11}
            textAnchor="middle"
            x={centerX}
            y={face.y + face.h * 0.7}
          >
            {legend.main}
          </text>
        </>
      ) : (
        <text
          style={legendStyle}
          dominantBaseline="central"
          fontSize={12.5}
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {legend.main}
        </text>
      )
    case 'corner': {
      const Icon = legend.icon
      const iconSize = 11.5
      const isLeft = legend.side === 'left'
      const iconX = isLeft ? face.x + face.w - CORNER - iconSize + 1.5 : face.x + CORNER - 1.5

      return (
        <>
          <Icon
            height={iconSize}
            strokeWidth={1.9}
            width={iconSize}
            x={iconX}
            y={face.y + CORNER - 2}
          />
          <text
            style={legendStyle}
            dominantBaseline="central"
            fontSize={7.5}
            textAnchor={isLeft ? 'start' : 'end'}
            x={isLeft ? face.x + CORNER : face.x + face.w - CORNER}
            y={face.y + face.h - CORNER - 2}
          >
            {legend.text}
          </text>
        </>
      )
    }
    case 'mod': {
      const Icon = legend.icon

      if (Icon && legend.text) {
        const startX = centerX - (legend.text.length * 4.9 + 12) / 2
        return (
          <>
            <Icon height={10} strokeWidth={1.8} width={10} x={startX} y={centerY - 5} />
            <text
              style={legendStyle}
              dominantBaseline="central"
              fontSize={9.5}
              x={startX + 12.5}
              y={centerY}
            >
              {legend.text}
            </text>
          </>
        )
      }

      if (Icon) {
        return <Icon height={15} strokeWidth={1.7} width={15} x={centerX - 7.5} y={centerY - 7.5} />
      }

      return (
        <text
          style={legendStyle}
          dominantBaseline="central"
          fontSize={9.5}
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {legend.text}
        </text>
      )
    }
    default:
      return null
  }
}

interface KeyShadowProps {
  placed: PlacedKey
}

export const KeyShadow: React.FC<KeyShadowProps> = memo(({ placed }) => {
  const { store, theme } = useMechanicalKeyboard()
  const pressed = useKeyState(store, placed.spec.code)
  const { ox, oy, ow, oh } = getKeyGeometry(placed)
  const darkCase = luminance(theme.case.bottom) < 0.4
  const offset = pressed ? 0.4 : 1.6

  return (
    <rect
      fill={`rgba(${theme.case.shadowRgb}, ${darkCase ? 0.9 : 0.38})`}
      height={oh}
      opacity={pressed ? 0.6 : 1}
      rx={KEY_RADIUS}
      width={ow}
      x={ox}
      y={oy + offset}
    />
  )
})

KeyShadow.displayName = 'KeyShadow'

interface KeycapProps {
  placed: PlacedKey
}

export const Keycap: React.FC<KeycapProps> = memo(({ placed }) => {
  const { ids, press, release, store, theme, disabled } = useMechanicalKeyboard()
  const { spec } = placed
  const pressed = useKeyState(store, spec.code)
  const capsLock = useKeyState(store, CAPS_LOCK_STATE)
  const variantName = getKeyVariantName(spec.code)
  const variant = theme.variants[variantName]
  const lightKeycap = luminance(variant.bg) > 0.6
  const geometry = getKeyGeometry(placed)
  const { ox, oy, ow, oh, fx, fy, fw, fh } = geometry
  const faceCenterX = fx + fw / 2
  const cornerRadius = KEY_FACE.radius * 0.3
  const corners = {
    tl: `${fx + cornerRadius},${fy + cornerRadius}`,
    tr: `${fx + fw - cornerRadius},${fy + cornerRadius}`,
    br: `${fx + fw - cornerRadius},${fy + fh - cornerRadius}`,
    bl: `${fx + cornerRadius},${fy + fh - cornerRadius}`,
  }
  const walls = {
    back: `M${ox},${oy}H${ox + ow}L${corners.tr}L${corners.tl}Z`,
    front: `M${ox},${oy + oh}H${ox + ow}L${corners.br}L${corners.bl}Z`,
    left: `M${ox},${oy}L${corners.tl}L${corners.bl}L${ox},${oy + oh}Z`,
    right: `M${ox + ow},${oy}L${corners.tr}L${corners.br}L${ox + ow},${oy + oh}Z`,
  }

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
      // pointer capture may not be available in older browsers
    }

    press(spec.code, 'pointer')
  }

  const handlePointerUp = () => {
    release(spec.code, 'pointer')
  }

  return (
    <g
      aria-label={spec.label}
      aria-pressed={spec.code === 'CapsLock' ? capsLock : undefined}
      className={s.Key}
      onLostPointerCapture={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      role="button"
      style={{
        transformBox: 'fill-box',
        transformOrigin: 'center',
        transform: pressed ? `scale(${KEY_PRESS_SCALE}) translateY(0.6px)` : 'none',
        transitionDuration: pressed ? '40ms' : '110ms',
        transitionTimingFunction: pressed
          ? 'cubic-bezier(0.3, 0.6, 0.4, 1)'
          : 'cubic-bezier(0.2, 0.8, 0.3, 1)',
      }}
    >
      <g clipPath={`url(#${ids}-cap-${spec.code})`}>
        <clipPath id={`${ids}-cap-${spec.code}`}>
          <rect height={oh} rx={KEY_RADIUS} width={ow} x={ox} y={oy} />
        </clipPath>
        <rect fill={`url(#${ids}-skirt-${variantName})`} height={oh} width={ow} x={ox} y={oy} />
        <path d={walls.back} fill={shade(variant.bg, lightKeycap ? 0.15 : 0.04)} />
        <path d={walls.left} fill={shade(variant.bg, lightKeycap ? -0.07 : -0.12)} />
        <path d={walls.right} fill={shade(variant.bg, lightKeycap ? -0.13 : -0.22)} />
        <path d={walls.front} fill={`url(#${ids}-skirt-${variantName})`} />
      </g>

      <rect
        fill={`rgba(0,0,0,${lightKeycap ? 0.14 : 0.32})`}
        filter={`url(#${ids}-soft)`}
        height={fh + 2.6}
        rx={KEY_FACE.radius + 1}
        width={fw + 1.6}
        x={fx - 0.8}
        y={fy - 0.2}
      />

      <rect
        fill={`url(#${ids}-face-${variantName})`}
        height={fh}
        rx={KEY_FACE.radius}
        width={fw}
        x={fx}
        y={fy}
      />
      <rect
        fill={`url(#${ids}-sheen-cap)`}
        height={fh}
        opacity={lightKeycap ? 1 : 0.6}
        rx={KEY_FACE.radius}
        width={fw}
        x={fx}
        y={fy}
      />
      <rect
        fill="none"
        height={fh - 0.7}
        rx={KEY_FACE.radius - 0.35}
        stroke={`url(#${ids}-rim-${variantName})`}
        strokeWidth={0.7}
        width={fw - 0.7}
        x={fx + 0.35}
        y={fy + 0.35}
      />

      {spec.homing ? (
        <rect
          fill={shade(variant.bg, lightKeycap ? -0.22 : 0.2)}
          height={1.4}
          opacity={0.8}
          rx={0.7}
          width={9}
          x={faceCenterX - 4.5}
          y={fy + fh - 5.5}
        />
      ) : null}

      <g fill={variant.text} style={{ color: variant.text }}>
        <KeyLegend face={{ x: fx, y: fy, w: fw, h: fh }} legend={spec.legend} />
      </g>

      <rect
        fill="#000"
        height={oh}
        opacity={pressed ? 0.07 : 0}
        rx={KEY_RADIUS}
        width={ow}
        x={ox}
        y={oy}
      />
    </g>
  )
})

Keycap.displayName = 'Keycap'
