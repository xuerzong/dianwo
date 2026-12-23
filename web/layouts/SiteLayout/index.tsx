'use client'

import type React from 'react'
import SiteFooter from '@/components/SiteFooter'
import SiteHeader from '@/components/SiteHeader'
import styles from './index.module.less'

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <div className={styles.Shell}>
      <SiteHeader />
      <div className={styles.Content}>{children}</div>
      <SiteFooter />
    </div>
  )
}

export default Layout
