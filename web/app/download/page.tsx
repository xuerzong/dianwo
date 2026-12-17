'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@dianwo/ui'
import { FaApple, FaWindows } from 'react-icons/fa6'
import { LuArrowLeft, LuDownload, LuGithub, LuMonitor } from 'react-icons/lu'
import ThemeToggle from '@/components/ThemeToggle'
import { fetchLatestRelease } from '@/services/latestRelease'
import styles from './page.module.less'

const repositoryUrl = 'https://github.com/xuerzong/dianwo-english'
const releasesUrl = `${repositoryUrl}/releases/latest`

type DevicePlatform = 'mac' | 'windows' | 'other' | null

const formatVersion = (version: string): string => {
  return version.startsWith('v') ? version : `v${version}`
}

const detectDevicePlatform = (): DevicePlatform => {
  const userAgent = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(userAgent)) {
    return 'other'
  } else if (/windows/i.test(userAgent)) {
    return 'windows'
  } else if (/macintosh|mac os x/i.test(userAgent)) {
    return 'mac'
  } else {
    return 'other'
  }
}

const DownloadPage: React.FC = () => {
  const [platform, setPlatform] = useState<DevicePlatform>(null)
  const releaseQuery = useQuery({
    queryKey: ['latest-release'],
    queryFn: fetchLatestRelease,
  })

  useEffect(() => {
    setPlatform(detectDevicePlatform())
  }, [])
  const release = releaseQuery.data
  const version = release ? formatVersion(release.version) : null
  const macUrl = release?.platforms['darwin-aarch64']?.url ?? releasesUrl
  const windowsUrl = release?.platforms['windows-x86_64']?.url ?? releasesUrl

  return (
    <div className={styles.Page}>
      <header className={styles.NavWrap}>
        <nav className={styles.Nav} aria-label="主导航">
          <a href="/" className={styles.Brand}>
            <img className={styles.BrandMark} src="/logo.svg" alt="" />
            <span>Dianwo 英语</span>
          </a>

          <div className={styles.NavLinks}>
            <Button asChild variant="ghost" size="sm" className={styles.NavLink}>
              <a href="/">
                <LuArrowLeft />
                返回首页
              </a>
            </Button>
            <Button asChild variant="ghost" size="sm" className={styles.NavLink}>
              <a href={repositoryUrl} target="_blank" rel="noreferrer">
                <LuGithub />
                GitHub
              </a>
            </Button>
            <ThemeToggle />
          </div>
        </nav>
      </header>

      <main className={styles.Main}>
        <span className={styles.Eyebrow}>
          <LuDownload />
          下载 Dianwo 英语
        </span>
        <h1 className={styles.Title}>选择你的平台</h1>
        <p className={styles.Subtitle}>
          模型与数据保存在本机，安装后即可离线使用。支持 macOS（Apple Silicon）与 Windows x64。
        </p>

        <div className={styles.VersionBadge}>
          <span className={styles.VersionLabel}>当前版本</span>
          <strong className={styles.VersionValue}>
            {version ? version : releaseQuery.isPending ? '读取中…' : '暂不可用'}
          </strong>
        </div>

        <section className={styles.DownloadGrid} aria-label="下载安装包">
          <article
            className={styles.PlatformCard}
            data-active={platform === 'mac' ? 'true' : undefined}
          >
            <div className={styles.PlatformHead}>
              <span className={styles.PlatformIcon}>
                <FaApple />
              </span>
              <div>
                <h2 className={styles.PlatformName}>macOS</h2>
                <p className={styles.PlatformMeta}>Apple Silicon · aarch64</p>
              </div>
              {platform === 'mac' && <span className={styles.RecommendBadge}>当前设备</span>}
            </div>
            <p className={styles.PlatformDesc}>
              适用于 M1、M2、M3、M4 等 Apple Silicon 芯片的 Mac，下载 DMG 安装包。
            </p>
            <Button asChild block className={styles.DownloadButton}>
              <a href={macUrl}>
                <FaApple />
                下载 Mac 版
              </a>
            </Button>
          </article>

          <article
            className={styles.PlatformCard}
            data-active={platform === 'windows' ? 'true' : undefined}
          >
            <div className={styles.PlatformHead}>
              <span className={styles.PlatformIcon}>
                <FaWindows />
              </span>
              <div>
                <h2 className={styles.PlatformName}>Windows</h2>
                <p className={styles.PlatformMeta}>Windows 10/11 · x64</p>
              </div>
              {platform === 'windows' && <span className={styles.RecommendBadge}>当前设备</span>}
            </div>
            <p className={styles.PlatformDesc}>
              适用于 64 位 Windows 10/11，下载安装程序后按提示完成安装。
            </p>
            <Button asChild block className={styles.DownloadButton}>
              <a href={windowsUrl}>
                <FaWindows />
                下载 Windows 版
              </a>
            </Button>
          </article>
        </section>

        <p className={styles.Footnote}>
          {releaseQuery.isError ? (
            <>
              版本信息读取失败，按钮将跳转到 GitHub Releases。
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  releaseQuery.refetch()
                }}
              >
                重试
              </Button>
            </>
          ) : (
            <>
              <LuMonitor />
              其他平台或历史版本请前往{' '}
              <a
                href={releasesUrl}
                className={styles.FootnoteLink}
                target="_blank"
                rel="noreferrer"
              >
                GitHub Releases
              </a>{' '}
              查看。
            </>
          )}
        </p>
      </main>

      <footer className={styles.Footer}>
        <div className={styles.FooterInner}>
          <div className={styles.FooterBrand}>
            <img src="/logo.svg" alt="" />
            <span>Dianwo 英语</span>
            <span className={styles.FooterYear}>© 2026</span>
          </div>
          <p>本地运行 · 完全离线 · 支持 macOS（Apple Silicon）与 Windows x64</p>
        </div>
      </footer>
    </div>
  )
}

export default DownloadPage
