'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import BoringAvatar from 'boring-avatars'
import { themeColors } from '@dianwo.co/constants'
import { cx } from '../lib/cx'
import s from './index.module.less'

const AVATAR_COLORS = [themeColors.blue[500], themeColors.orange[500], themeColors.green[500]]

export interface UserAvatarProps {
  seed: string
  src?: string | null
  alt?: string
  className?: string
}

export const UserAvatar: React.FC<UserAvatarProps> = ({ seed, src, alt = '', className }) => {
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    setImageFailed(false)
  }, [src])

  const showImage = Boolean(src) && !imageFailed

  return (
    <span className={cx(s.Avatar, className)}>
      {showImage && src ? (
        <img
          className={s.Image}
          src={src}
          alt={alt}
          onError={() => {
            setImageFailed(true)
          }}
        />
      ) : (
        <BoringAvatar
          name={seed || 'user'}
          colors={AVATAR_COLORS}
          variant="beam"
          className={s.Beam}
        />
      )}
    </span>
  )
}
