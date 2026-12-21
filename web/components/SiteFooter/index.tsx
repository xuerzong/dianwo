'use client'

import type React from 'react'
import { BookOpen } from 'lucide-react'
import { GithubIcon } from '@dianwo.co/ui'
import { cdnUrl } from '@/lib/cdn'
import styles from './index.module.less'

const docsUrl = 'https://docs.dianwo.cc'
const repositoryUrl = 'https://github.com/xuerzong/dianwo-english'

const SiteFooter: React.FC = () => {
  return (
    <footer className={styles.Footer}>
      <div className={styles.Inner}>
        <div className={styles.Brand}>
          <img src={cdnUrl('/logo.svg')} alt="" />
          <span>Dianwo 英语</span>
          <span className={styles.Year}>© 2026</span>
        </div>
        <p className={styles.Desc}>
          本地运行 · 完全离线 · 支持 macOS（Apple Silicon）与 Windows x64
        </p>
        <div className={styles.Links}>
          <a href={docsUrl} className={styles.Link}>
            <BookOpen />
            文档
          </a>
          <a href={repositoryUrl} target="_blank" rel="noreferrer" className={styles.Link}>
            <GithubIcon />
            GitHub
          </a>
        </div>
      </div>
    </footer>
  )
}

export default SiteFooter
