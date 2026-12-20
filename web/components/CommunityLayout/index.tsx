'use client'

import type React from 'react'
import styles from './index.module.less'

export const CommunityLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <div className={styles.Page}>
      <main className={styles.Main}>{children}</main>
    </div>
  )
}
