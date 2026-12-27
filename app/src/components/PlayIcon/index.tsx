import type React from 'react'
import { VolumeHigh } from '@coolicons/react'
import { VolumeHigh as VolumeHighFill } from '@coolicons/react/fill'
import { Spinner } from '@dianwo.co/ui'
import { cx } from '@/utils'
import s from './index.module.less'

interface PlayIconProps {
  loading?: boolean
  playing?: boolean
  className?: string
}

export const PlayIcon: React.FC<PlayIconProps> = ({
  loading = false,
  playing = false,
  className,
}) => {
  const showPlaying = playing
  const showLoading = loading && !playing
  const showIdle = !playing && !loading

  return (
    <span className={cx(s.PlayIcon, className)}>
      <VolumeHigh aria-hidden="true" className={cx(s.Icon, showIdle && s.Visible)} />
      <VolumeHighFill
        aria-hidden="true"
        className={cx(s.Icon, s.Fill, showPlaying && s.Visible)}
      />
      <Spinner className={cx(s.Icon, showLoading && s.Visible)} />
    </span>
  )
}
