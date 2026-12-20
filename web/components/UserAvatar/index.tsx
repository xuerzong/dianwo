'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import BoringAvatar from 'boring-avatars'
import { themeColors } from '@dianwo.co/constants'
import styles from './index.module.less'

const AVATAR_COLORS = [themeColors.blue[500], themeColors.orange[500], themeColors.green[500]]

interface UserAvatarProps {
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
  const avatarClassName = className ? `${styles.Avatar} ${className}` : styles.Avatar

  return (
    <span className={avatarClassName}>
      {showImage && src ? (
        <img
          className={styles.Image}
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
          className={styles.Beam}
        />
      )}
    </span>
  )
}
