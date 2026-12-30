'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@dianwo.co/ui'
import { FaAndroid, FaApple, FaChrome, FaWindows } from 'react-icons/fa6'
import { LuMonitor } from 'react-icons/lu'
import {
  fetchLatestRelease,
  formatReleaseVersion,
  getDownloadableAssets,
  getReleaseUrl,
  releasesUrl,
} from '@/services/latestRelease'
import styles from './page.module.less'

type DevicePlatform = 'mac' | 'windows' | 'android' | 'other' | null

const detectDevicePlatform = (): DevicePlatform => {
  const userAgent = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(userAgent)) {
    return 'other'
  } else if (/android/i.test(userAgent)) {
    return 'android'
  } else if (/windows/i.test(userAgent)) {
    return 'windows'
  } else if (/macintosh|mac os x/i.test(userAgent)) {
    return 'mac'
  } else {
    return 'other'
  }
}

const formatFileSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '—'
  }
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }
  return `${bytes} B`
}

const Page: React.FC = () => {
  const [platform, setPlatform] = useState<DevicePlatform>(null)
  const releaseQuery = useQuery({
    queryKey: ['latest-release'],
    queryFn: fetchLatestRelease,
  })

  useEffect(() => {
    setPlatform(detectDevicePlatform())
  }, [])
  const release = releaseQuery.data
  const version = release ? formatReleaseVersion(release.version) : null
  const macUrl = getReleaseUrl(release, 'darwin-aarch64')
  const windowsUrl = getReleaseUrl(release, 'windows-x86_64')
  const androidUrl = getReleaseUrl(release, 'android-arm64')
  const chromeUrl = getReleaseUrl(release, 'chrome-extension')
  const releaseAssets = getDownloadableAssets(release?.assets ?? [])

  return (
    <div className={styles.Page}>
      <main className={styles.Main}>
        <h1 className={styles.Title}>选择你的平台</h1>
        <p className={styles.Subtitle}>
          模型与数据保存在本机，安装后即可离线使用。支持 macOS（Apple Silicon）、Windows x64、
          Android（arm64）与 Chrome 扩展。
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
              <span className={`${styles.PlatformIcon} ${styles.PlatformIconBlue}`}>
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

          <article
            className={styles.PlatformCard}
            data-active={platform === 'android' ? 'true' : undefined}
          >
            <div className={styles.PlatformHead}>
              <span className={`${styles.PlatformIcon} ${styles.PlatformIconGreen}`}>
                <FaAndroid />
              </span>
              <div>
                <h2 className={styles.PlatformName}>Android</h2>
                <p className={styles.PlatformMeta}>Android 8+ · arm64</p>
              </div>
              {platform === 'android' && <span className={styles.RecommendBadge}>当前设备</span>}
            </div>
            <p className={styles.PlatformDesc}>
              适用于 arm64 架构的 Android 设备，下载 APK 安装包，安装前需允许安装未知来源应用。
            </p>
            <Button asChild block className={styles.DownloadButton}>
              <a href={androidUrl}>
                <FaAndroid />
                下载 Android 版
              </a>
            </Button>
          </article>

          <article className={styles.PlatformCard}>
            <div className={styles.PlatformHead}>
              <span className={`${styles.PlatformIcon} ${styles.PlatformIconChrome}`}>
                <FaChrome />
              </span>
              <div>
                <h2 className={styles.PlatformName}>Chrome 扩展</h2>
                <p className={styles.PlatformMeta}>Chrome / Edge · Manifest V3</p>
              </div>
            </div>
            <p className={styles.PlatformDesc}>
              下载扩展压缩包，解压后在 chrome://extensions
              开启开发者模式，点击「加载已解压的扩展程序」选择解压目录。
            </p>
            <Button asChild block className={styles.DownloadButton}>
              <a href={chromeUrl}>
                <FaChrome />
                下载 Chrome 扩展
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

        {releaseAssets.length > 0 && (
          <section className={styles.AllFiles} aria-labelledby="download-all-files">
            <div className={styles.AllFilesHeader}>
              <div>
                <h2 className={styles.AllFilesTitle} id="download-all-files">
                  全部文件
                </h2>
                <p className={styles.AllFilesDesc}>
                  {version ? `当前版本 ${version}` : '最新版本'} · 所有安装包均托管在 GitHub
                  Releases
                </p>
              </div>
              <a
                href={releasesUrl}
                className={styles.AllFilesLink}
                target="_blank"
                rel="noreferrer"
              >
                GitHub Release
              </a>
            </div>

            <div className={styles.TableScroll}>
              <table className={styles.Table}>
                <thead>
                  <tr>
                    <th>系统</th>
                    <th>版本</th>
                    <th>文件</th>
                    <th>大小</th>
                    <th>下载</th>
                  </tr>
                </thead>
                <tbody>
                  {releaseAssets.map((asset) => {
                    const archLabel = asset.detail ? `${asset.arch} · ${asset.detail}` : asset.arch
                    return (
                      <tr key={asset.name}>
                        <td>
                          <div className={styles.SystemCell}>
                            <span className={styles.SystemName}>{asset.platform}</span>
                            {archLabel && <span className={styles.SystemArch}>{archLabel}</span>}
                          </div>
                        </td>
                        <td className={styles.VersionCell}>{version ?? '—'}</td>
                        <td className={styles.FileCell}>
                          <code>{asset.name}</code>
                        </td>
                        <td className={styles.SizeCell}>{formatFileSize(asset.size)}</td>
                        <td className={styles.ActionCell}>
                          <Button asChild size="xs" variant="soft">
                            <a href={asset.url} title={asset.name}>
                              下载
                            </a>
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

export default Page
