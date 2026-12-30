'use client'

import type React from 'react'
import styles from './index.module.less'

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <div className={styles.Page}>
      <main className={styles.Main}>{children}</main>
    </div>
  )
}

export default Layout
