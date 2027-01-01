'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { Drawer } from 'vaul'
import { ArrowLeft, TextAlignStart } from 'lucide-react'
import { CircleUserIcon, KeyIcon, PaletteIcon } from '@coolicons/react/fill'
import { DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import { Logo, LogoIcon } from '@dianwo.co/ui'
import {
  AppSidebar,
  FolderNavIcon,
  HouseNavIcon,
  type AppSidebarNavItem,
} from '@dianwo.co/ui/views'
import styles from './index.module.less'

const COLLAPSED_STORAGE_KEY = 'dianwo.sidebar.collapsed'

interface DashboardUser {
  id: string
  name: string
  avatar: string | null
}

interface DashboardLayoutProps {
  user?: DashboardUser | null
}

const isActivePath = (pathname: string, href: string): boolean => {
  if (href === '/') {
    return pathname === '/'
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

const DashboardLayout: React.FC<React.PropsWithChildren<DashboardLayoutProps>> = ({
  user = null,
  children,
}) => {
  const pathname = usePathname() ?? '/'
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === '1')
    } catch {
      // Ignore storage access errors.
    }
  }, [])

  const updateCollapsed = (value: boolean) => {
    setCollapsed(value)
    try {
      window.localStorage.setItem(COLLAPSED_STORAGE_KEY, value ? '1' : '0')
    } catch {
      // Ignore storage access errors.
    }
  }

  const isSettingsMode = pathname === '/settings' || pathname.startsWith('/settings/')
  const mainNavItems: AppSidebarNavItem[] = [
    { key: 'home', href: '/', label: '主页', icon: HouseNavIcon, active: pathname === '/' },
    {
      key: 'collections',
      href: '/collections',
      label: '集合',
      icon: FolderNavIcon,
      active: isActivePath(pathname, '/collections'),
    },
  ]
  const settingsNavItems: AppSidebarNavItem[] = [
    {
      key: 'back',
      href: '/',
      label: '返回',
      icon: ArrowLeft,
    },
    {
      key: 'appearance',
      href: '/settings',
      label: '外观',
      icon: PaletteIcon,
      active: pathname === '/settings',
    },
    {
      key: 'account',
      href: '/settings/account',
      label: '账户',
      icon: CircleUserIcon,
      active: pathname === '/settings/account',
    },
    {
      key: 'tokens',
      href: '/settings/tokens',
      label: '令牌',
      icon: KeyIcon,
      active: pathname === '/settings/tokens',
    },
  ]
  const navItems = isSettingsMode ? settingsNavItems : mainNavItems

  const handleNavigate = (href: string) => {
    setMenuOpen(false)
    router.push(href)
  }

  const handleBrandClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    if (menuOpen) {
      setMenuOpen(false)
      router.push('/')
      return
    }
    if (collapsed) {
      updateCollapsed(false)
      return
    }
    router.push('/')
  }

  const settingsHref = user ? '/settings' : null

  const sidebarProps = {
    brand: <Logo />,
    collapsedBrand: <LogoIcon />,
    brandHref: '/',
    onBrandClick: handleBrandClick,
    navAriaLabel: '主导航',
    navItems,
    onNavigate: handleNavigate,
    onGithubClick: () => {
      window.open(DEFAULT_REPOSITORY_URL, '_blank', 'noopener,noreferrer')
    },
    settingsLabel: '设置',
    onSettingsClick: settingsHref
      ? () => {
          handleNavigate(settingsHref)
        }
      : undefined,
    collapseLabel: '收起侧边栏',
    expandLabel: '展开侧边栏',
    closeLabel: '关闭导航',
  }

  return (
    <div className={styles.Shell} data-collapse={collapsed ? '' : undefined}>
      <aside className={styles.Sidebar}>
        <AppSidebar
          {...sidebarProps}
          collapsed={collapsed}
          onToggleCollapse={() => updateCollapsed(true)}
        />
      </aside>

      <Drawer.Root direction="left" open={menuOpen} onOpenChange={setMenuOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className={styles.DrawerOverlay} />
          <Drawer.Content className={styles.DrawerContent}>
            <aside className={styles.DrawerSidebar}>
              <AppSidebar {...sidebarProps} mobile onClose={() => setMenuOpen(false)} />
            </aside>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      <button
        type="button"
        className={styles.MobileExpand}
        aria-label="展开侧边栏"
        title="展开侧边栏"
        onClick={() => setMenuOpen(true)}
      >
        <TextAlignStart />
      </button>

      <main className={styles.Content}>{children}</main>
    </div>
  )
}

export default DashboardLayout
