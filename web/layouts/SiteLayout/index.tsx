'use client'

import type React from 'react'
import styles from './index.module.less'

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <div className={styles.Shell}>
      <div className={styles.Content}>{children}</div>
    </div>
  )
}

export default Layout
