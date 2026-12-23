import type React from 'react'
import { useId } from 'react'
import { cx } from '../lib/cx'
import s from './index.module.less'

export interface FolderIconProps {
  color: string
  label?: string
  onOpen?: () => void
  showLabel?: boolean
  className?: string
}

type Rgb = [number, number, number]

const REFERENCE_COLOR: Rgb = [91, 190, 235]

const parseHex = (hex: string): Rgb | null => {
  const value = hex.trim().replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(value)) {
    return null
  }
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ]
}

const clampChannel = (value: number): number => Math.min(255, Math.max(0, Math.round(value)))

const tint = (base: Rgb, stop: Rgb): string => {
  const channels = stop.map((channel, index) =>
    clampChannel((channel * base[index]) / REFERENCE_COLOR[index])
  )
  return `rgb(${channels.join(', ')})`
}

const BACK_STOPS: Array<{ offset: string; color: Rgb }> = [
  { offset: '0%', color: [130, 209, 243] },
  { offset: '17%', color: [89, 190, 235] },
  { offset: '43%', color: [77, 181, 229] },
  { offset: '82%', color: [58, 168, 220] },
  { offset: '100%', color: [50, 162, 215] },
]

const FRONT_STOPS: Array<{ offset: string; color: Rgb }> = [
  { offset: '0%', color: [143, 218, 249] },
  { offset: '5%', color: [113, 206, 246] },
  { offset: '21%', color: [106, 201, 243] },
  { offset: '53.5%', color: [91, 190, 235] },
  { offset: '86%', color: [76, 180, 228] },
  { offset: '97%', color: [72, 176, 226] },
  { offset: '98.2%', color: [69, 175, 223] },
  { offset: '100%', color: [62, 157, 202] },
]

const BACK_PATH =
  'M 112 134 H 300 C 338 134 354 150 368 174 C 382 190 402 201 432 201 H 900 C 954 201 981 224 981 270 V 816 C 981 864 959 888 921 888 H 102 C 64 888 42 864 42 816 V 196 C 42 158 68 134 112 134 Z'

const FRONT_PATH =
  'M 42 326 C 42 298 66 269 112 269 H 911 C 957 269 981 298 981 326 V 816 C 981 864 959 888 921 888 H 102 C 64 888 42 864 42 816 Z'

export const FolderIcon: React.FC<FolderIconProps> = ({
  color,
  label,
  onOpen,
  showLabel = true,
  className,
}) => {
  const base = parseHex(color) ?? REFERENCE_COLOR
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const backId = `folder-back-${rawId}`
  const frontId = `folder-front-${rawId}`
  const highlightId = `folder-highlight-${rawId}`
  const clipId = `folder-clip-${rawId}`
  const blurId = `folder-blur-${rawId}`

  const content = (
    <>
      <svg className={s.Svg} viewBox="0 0 1024 1024" aria-hidden="true">
        <defs>
          <linearGradient
            id={backId}
            x1="0"
            y1="134"
            x2="0"
            y2="288"
            gradientUnits="userSpaceOnUse"
          >
            {BACK_STOPS.map((stop) => (
              <stop key={stop.offset} offset={stop.offset} stopColor={tint(base, stop.color)} />
            ))}
          </linearGradient>
          <linearGradient
            id={frontId}
            x1="0"
            y1="269"
            x2="0"
            y2="888"
            gradientUnits="userSpaceOnUse"
          >
            {FRONT_STOPS.map((stop) => (
              <stop key={stop.offset} offset={stop.offset} stopColor={tint(base, stop.color)} />
            ))}
          </linearGradient>
          <linearGradient
            id={highlightId}
            x1="0"
            y1="269"
            x2="0"
            y2="888"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
            <stop offset="0.05" stopColor="#ffffff" stopOpacity="0.2" />
            <stop offset="0.12" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={FRONT_PATH} />
          </clipPath>
          <filter id={blurId} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>

        <path d={BACK_PATH} fill={`url(#${backId})`} />
        <path d={FRONT_PATH} fill={`url(#${frontId})`} />
        <g clipPath={`url(#${clipId})`}>
          <path
            d={FRONT_PATH}
            fill="none"
            stroke={`url(#${highlightId})`}
            strokeWidth="24"
            strokeLinejoin="round"
            filter={`url(#${blurId})`}
          />
        </g>
      </svg>
      {showLabel && label ? <span className={s.Label}>{label}</span> : null}
    </>
  )

  if (!onOpen) {
    return (
      <span className={cx(s.Folder, className)} title={label}>
        {content}
      </span>
    )
  }

  return (
    <button
      type="button"
      className={cx(s.Folder, s.Interactive, className)}
      title={label}
      aria-label={label}
      onClick={onOpen}
    >
      {content}
    </button>
  )
}
