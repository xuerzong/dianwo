'use client'

import type React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { IconType } from 'react-icons'
import { LuDownload, LuHouse, LuUsers } from 'react-icons/lu'
import { Button } from '@dianwo/ui'
import ThemeToggle from '@/components/ThemeToggle'
import styles from './index.module.less'

interface SiteNavItem {
  href: string
  label: string
  Icon: IconType
}

const NAV_ITEMS: SiteNavItem[] = [
  { href: '/', label: '首页', Icon: LuHouse },
  { href: '/download', label: '下载', Icon: LuDownload },
  { href: '/community', label: '社区', Icon: LuUsers },
]

const isActivePath = (pathname: string, href: string): boolean => {
  if (href === '/') {
    return pathname === '/'
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

const SiteHeader: React.FC = () => {
  const pathname = usePathname() ?? '/'

  return (
    <header className={styles.Header}>
      <nav className={styles.Nav} aria-label="主导航">
        <Link href="/" className={styles.Brand}>
          <img className={styles.BrandMark} src="/logo.svg" alt="" />
          <span>Dianwo 英语</span>
        </Link>
        <div className={styles.Actions}>
          {NAV_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href)
            const Icon = item.Icon
            return (
              <Button
                key={item.href}
                asChild
                variant={active ? 'soft' : 'ghost'}
                size="sm"
                className={styles.NavLink}
              >
                <Link href={item.href} aria-current={active ? 'page' : undefined}>
                  <Icon />
                  {item.label}
                </Link>
              </Button>
            )
          })}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  )
}

export default SiteHeader
