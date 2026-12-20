'use client'

import type React from 'react'
import SiteFooter from '@/components/SiteFooter'
import SiteHeader from '@/components/SiteHeader'
import styles from './layout.module.less'

const SiteLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <div className={styles.Shell}>
      <SiteHeader />
      <div className={styles.Content}>{children}</div>
      <SiteFooter />
    </div>
  )
}

export default SiteLayout
