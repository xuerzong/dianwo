'use client'

import React from 'react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'
import s from './index.module.less'

type FolderSize = 'sm' | 'md' | 'lg'

interface FolderProps {
  color?: string
  label?: string
  size?: FolderSize
  onOpen?: () => void
  className?: string
  style?: React.CSSProperties
}

const SPRING = { type: 'spring', stiffness: 300, damping: 22 } as const

const sizeClass: Record<FolderSize, string> = {
  sm: s.Sm,
  md: s.Md,
  lg: s.Lg,
}

const sizeMotion: Record<FolderSize, { hoverY: number; hoverBackY: number }> = {
  sm: { hoverY: -3, hoverBackY: -4 },
  md: { hoverY: -3, hoverBackY: -5 },
  lg: { hoverY: -4, hoverBackY: -6 },
}

const parseHex = (hex: string): [number, number, number] | null => {
  const value = hex.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(value)) {
    return null
  }
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

const mix = (hex: string, target: [number, number, number], amount: number, alpha = 1): string => {
  const source = parseHex(hex) ?? [61, 139, 255]
  const channels = source.map((channel, index) =>
    Math.round(channel + (target[index] - channel) * amount)
  )
  return alpha === 1 ? `rgb(${channels.join(', ')})` : `rgba(${channels.join(', ')}, ${alpha})`
}

const luma = (hex: string): number => {
  const rgb = parseHex(hex) ?? [61, 139, 255]
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
}

const palette = (color: string) => {
  const base = parseHex(color) ? color : '#3d8bff'
  const brightness = luma(base)
  const white: [number, number, number] = [255, 255, 255]
  const dark = brightness < 0.3
  return {
    bg: `linear-gradient(180deg, ${mix(base, white, 0.25)}, ${base})`,
    border: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.35)',
    flap: mix(base, white, 0.32, 0.5),
    paperBack: mix(base, white, 0.78, 0.6),
    paperFront: mix(base, white, 0.92),
    paperLine: mix(base, white, 0.55, 0.4),
    paperBorder: mix(base, white, 0.75),
    labelBg: dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.22)',
  }
}

const FolderComponent: React.FC<FolderProps> = ({
  color = '#3d8bff',
  label,
  size = 'lg',
  onOpen,
  className,
  style,
}) => {
  const theme = palette(color)
  const motionValues = sizeMotion[size]

  return (
    <motion.div
      data-slot="folder"
      aria-label={label ?? 'Folder'}
      role="button"
      tabIndex={0}
      initial="rest"
      whileHover="hover"
      animate="rest"
      variants={{ rest: {}, hover: {} }}
      className={cn(s.Folder, sizeClass[size], className)}
      style={
        {
          '--folder-bg': theme.bg,
          '--folder-border': theme.border,
          '--flap': theme.flap,
          '--paper-back': theme.paperBack,
          '--paper-front': theme.paperFront,
          '--paper-line': theme.paperLine,
          '--paper-border': theme.paperBorder,
          '--label-bg': theme.labelBg,
          ...style,
        } as React.CSSProperties
      }
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') {
          return
        }
        event.preventDefault()
        onOpen?.()
      }}
    >
      <div className={s.Flap}>
        <div className={s.TabRow}>
          <div className={cn(s.TabLeft, s.FlapPiece)} />
          <div className={cn(s.TabRight, s.FlapPiece)} />
          <div className={s.TabBridge} />
        </div>
        <div className={cn(s.FlapBody, s.FlapPiece)} />
      </div>

      <div className={s.Papers}>
        <motion.div
          className={s.PaperBack}
          variants={{
            rest: { rotate: 4, y: 0, transition: SPRING },
            hover: { rotate: 6, y: motionValues.hoverBackY, transition: SPRING },
          }}
        />
        <motion.div
          className={s.PaperBack}
          variants={{
            rest: { rotate: -4, y: 0, transition: SPRING },
            hover: { rotate: -6, y: motionValues.hoverBackY, transition: SPRING },
          }}
        />
        <motion.div
          className={s.PaperFront}
          variants={{
            rest: { y: 0, transition: SPRING },
            hover: { y: motionValues.hoverY, transition: SPRING },
          }}
        >
          <div className={s.PaperContent}>
            <div className={cn(s.PaperLine, s.Line1)} />
            <div className={cn(s.PaperLine, s.Line2)} />
            <div className={cn(s.PaperLine, s.Line3)} />
          </div>
        </motion.div>
      </div>

      {label && (
        <span className={s.Label} title={label}>
          {label}
        </span>
      )}
    </motion.div>
  )
}

export default FolderComponent

export { FolderComponent as Folder }
export type { FolderProps }
