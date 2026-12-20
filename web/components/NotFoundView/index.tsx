'use client'

import type React from 'react'
import Link from 'next/link'
import { Button } from '@dianwo.co/ui'
import styles from './index.module.less'

export const NotFoundView: React.FC = () => {
  return (
    <div className={styles.Page}>
      <p className={styles.Code}>404</p>
      <h1 className={styles.Title}>页面不存在</h1>
      <p className={styles.Description}>你访问的页面不存在，或链接已经失效。</p>
      <div className={styles.Actions}>
        <Button asChild>
          <Link href="/">返回首页</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/resources">浏览资源</Link>
        </Button>
      </div>
    </div>
  )
}
