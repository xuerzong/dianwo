'use client'

import type React from 'react'
import { LuGithub } from 'react-icons/lu'
import styles from './index.module.less'

const repositoryUrl = 'https://github.com/xuerzong/dianwo-english'

const SiteFooter: React.FC = () => {
  return (
    <footer className={styles.Footer}>
      <div className={styles.Inner}>
        <div className={styles.Brand}>
          <img src="/logo.svg" alt="" />
          <span>Dianwo 英语</span>
          <span className={styles.Year}>© 2026</span>
        </div>
        <p className={styles.Desc}>
          本地运行 · 完全离线 · 支持 macOS（Apple Silicon）与 Windows x64
        </p>
        <a href={repositoryUrl} target="_blank" rel="noreferrer" className={styles.Link}>
          <LuGithub />
          GitHub
        </a>
      </div>
    </footer>
  )
}

export default SiteFooter
