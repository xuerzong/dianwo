import type { Metadata } from 'next'
import type React from 'react'
import styles from './layout.module.less'

export const metadata: Metadata = {
  title: '资源 — Dianwo 英语',
  description: '浏览公开的英语单词、短语、句子和集合。',
}

const CommunityLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <div className={styles.Page}>
      <main className={styles.Main}>{children}</main>
    </div>
  )
}

export default CommunityLayout
