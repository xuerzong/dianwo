'use client'

import type React from 'react'
import { Button } from '@dianwo.co/ui'
import { APP_URL, SITE_URL } from '@/lib/site'
import styles from './index.module.less'

export const NotFoundView: React.FC = () => {
  return (
    <div className={styles.Page}>
      <p className={styles.Code}>404</p>
      <h1 className={styles.Title}>页面不存在</h1>
      <p className={styles.Description}>你访问的页面不存在，或链接已经失效。</p>
      <div className={styles.Actions}>
        <Button asChild>
          <a href={SITE_URL}>返回首页</a>
        </Button>
        <Button asChild variant="secondary">
          <a href={`${APP_URL}/resources`}>浏览资源</a>
        </Button>
      </div>
    </div>
  )
}
