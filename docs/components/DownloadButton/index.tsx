'use client'

import type React from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { FaAndroid, FaApple, FaChrome, FaWindows } from 'react-icons/fa6'
import { LuChevronDown, LuDownload } from 'react-icons/lu'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@dianwo.co/ui'
import { fetchLatestRelease, formatReleaseVersion, getReleaseUrl } from '@/services/latestRelease'
import styles from './index.module.less'

interface DownloadButtonProps {
  size?: 'sm' | 'lg'
  label?: string
  menuAlign?: 'start' | 'center' | 'end'
}

const DownloadButton: React.FC<DownloadButtonProps> = ({
  size = 'lg',
  label = '下载应用',
  menuAlign = 'center',
}) => {
  const releaseQuery = useQuery({
    queryKey: ['latest-release'],
    queryFn: fetchLatestRelease,
  })
  const release = releaseQuery.data
  const version = release ? formatReleaseVersion(release.version) : null
  const macUrl = getReleaseUrl(release, 'darwin-aarch64')
  const windowsUrl = getReleaseUrl(release, 'windows-x86_64')
  const androidUrl = getReleaseUrl(release, 'android-arm64')
  const chromeUrl = getReleaseUrl(release, 'chrome-extension')

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size={size} className={styles.Trigger}>
          <LuDownload className={styles.TriggerIcon} />
          {label}
          <LuChevronDown className={styles.Chevron} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={menuAlign} className={styles.Menu}>
        <div className={styles.MenuHeader}>
          <span className={styles.MenuTitle}>选择下载平台</span>
          {version && <span className={styles.Version}>{version}</span>}
        </div>

        <DropdownMenuItem asChild className={styles.PlatformItem}>
          <a href={macUrl}>
            <span className={styles.PlatformIcon}>
              <FaApple />
            </span>
            <span className={styles.PlatformContent}>
              <span className={styles.PlatformName}>下载 macOS 版</span>
              <span className={styles.PlatformMeta}>Apple Silicon · aarch64</span>
            </span>
          </a>
        </DropdownMenuItem>

        <DropdownMenuItem asChild className={styles.PlatformItem}>
          <a href={windowsUrl}>
            <span className={`${styles.PlatformIcon} ${styles.PlatformIconBlue}`}>
              <FaWindows />
            </span>
            <span className={styles.PlatformContent}>
              <span className={styles.PlatformName}>下载 Windows 版</span>
              <span className={styles.PlatformMeta}>Windows 10/11 · x64</span>
            </span>
          </a>
        </DropdownMenuItem>

        <DropdownMenuItem asChild className={styles.PlatformItem}>
          <a href={androidUrl}>
            <span className={`${styles.PlatformIcon} ${styles.PlatformIconGreen}`}>
              <FaAndroid />
            </span>
            <span className={styles.PlatformContent}>
              <span className={styles.PlatformName}>下载 Android 版</span>
              <span className={styles.PlatformMeta}>Android 8+ · arm64</span>
            </span>
          </a>
        </DropdownMenuItem>

        <DropdownMenuItem asChild className={styles.PlatformItem}>
          <a href={chromeUrl}>
            <span className={`${styles.PlatformIcon} ${styles.PlatformIconChrome}`}>
              <FaChrome />
            </span>
            <span className={styles.PlatformContent}>
              <span className={styles.PlatformName}>下载 Chrome 扩展</span>
              <span className={styles.PlatformMeta}>Chrome / Edge · Manifest V3</span>
            </span>
          </a>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/download">查看下载页</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default DownloadButton
