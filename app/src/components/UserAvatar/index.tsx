import type React from 'react'
import { useEffect, useState } from 'react'
import { themeColors } from '@dianwo.co/constants'
import s from './index.module.less'

interface UserAvatarProps {
  seed: string
  src?: string | null
  alt?: string
}

const AVATAR_COLORS = [themeColors.blue[500], themeColors.orange[500], themeColors.green[500]]
const AVATAR_SIZE = 80
const BEAM_COUNT = 4

const hashString = (value: string): number => {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    hash = (hash << 5) - hash + code
    hash = hash & hash
  }
  return Math.abs(hash)
}

const getDigit = (value: number, index: number): number => {
  return Math.floor(value / 10 ** index) % 10
}

const isEvenDigit = (value: number, index: number): boolean => {
  return getDigit(value, index) % 2 === 0
}

const getUnit = (value: number, range: number, index?: number): number => {
  const unit = value % range
  if (index !== undefined && isEvenDigit(value, index)) {
    return -unit
  }
  return unit
}

const getColor = (value: number, colors: string[]): string => {
  return colors[value % colors.length]
}

const buildBeams = (seed: string): Array<{
  color: string
  translateX: number
  translateY: number
  rotate: number
  isSquare: boolean
}> => {
  const hash = hashString(seed)
  return Array.from({ length: BEAM_COUNT }, (_, index) => {
    return {
      color: getColor(hash + index, AVATAR_COLORS),
      translateX: getUnit(
        hash * (index + 1),
        AVATAR_SIZE / 2 - (index + 17),
        1
      ),
      translateY: getUnit(
        hash * (index + 1),
        AVATAR_SIZE / 2 - (index + 17),
        2
      ),
      rotate: getUnit(hash * (index + 1), 360),
      isSquare: !isEvenDigit(hash, 2),
    }
  })
}

export const UserAvatar: React.FC<UserAvatarProps> = ({ seed, src, alt = '' }) => {
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    setImageFailed(false)
  }, [src])

  if (src && !imageFailed) {
    return (
      <span className={s.Avatar}>
        <img className={s.Image} src={src} alt={alt} onError={() => setImageFailed(true)} />
      </span>
    )
  }

  const beams = buildBeams(seed)

  return (
    <span className={s.Avatar}>
      <svg
        className={s.Beam}
        viewBox={`0 0 ${AVATAR_SIZE} ${AVATAR_SIZE}`}
        fill="none"
        role="img"
        aria-label={alt || seed}
      >
        <rect width={AVATAR_SIZE} height={AVATAR_SIZE} fill={beams[0].color} />
        <rect
          x={(AVATAR_SIZE - 60) / 2}
          y={(AVATAR_SIZE - 20) / 2}
          width={AVATAR_SIZE}
          height={beams[1].isSquare ? AVATAR_SIZE : AVATAR_SIZE / 8}
          fill={beams[1].color}
          transform={`translate(${beams[1].translateX} ${beams[1].translateY}) rotate(${beams[1].rotate} ${AVATAR_SIZE / 2} ${AVATAR_SIZE / 2})`}
        />
        <circle
          cx={AVATAR_SIZE / 2}
          cy={AVATAR_SIZE / 2}
          fill={beams[2].color}
          r={AVATAR_SIZE / 5}
          transform={`translate(${beams[2].translateX} ${beams[2].translateY})`}
        />
        <line
          x1={0}
          y1={AVATAR_SIZE / 2}
          x2={AVATAR_SIZE}
          y2={AVATAR_SIZE / 2}
          strokeWidth={2}
          stroke={beams[3].color}
          transform={`translate(${beams[3].translateX} ${beams[3].translateY}) rotate(${beams[3].rotate} ${AVATAR_SIZE / 2} ${AVATAR_SIZE / 2})`}
        />
      </svg>
    </span>
  )
}
