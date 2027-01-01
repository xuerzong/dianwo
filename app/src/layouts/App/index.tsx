import React from 'react'
import { useEffect, useRef, useState } from 'react'
import { useLocalStorageState } from 'ahooks'
import { openUrl } from '@tauri-apps/plugin-opener'
import { TextAlignStart } from 'lucide-react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Drawer } from 'vaul'
import { DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import { Logo, LogoIcon } from '@dianwo.co/ui'
import {
  AppSidebar,
  FolderNavIcon,
  HouseNavIcon,
  type AppSidebarNavItem,
} from '@dianwo.co/ui/views'
import { SyncProgressToast } from '@/components/SyncProgressToast'
import { useApp } from '@/context/AppContext'
import { useEmbed } from '@/context/EmbedContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useIsMobileViewport } from '@/hooks/useIsMobileViewport'
import { useWindowDragRegion } from '@/hooks/useWindowDragRegion'
import { useTranslate } from '@/services/i18n'
import { isIosDevice, isTauri } from '@/utils'
import s from './index.module.less'

const FIRST_ENTRY_KEY = 'dianwo.models.first-entry.v1'

export const AppShell: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { openSettings } = useSettingsModal()
  const { models } = useApp()
  const { embedded } = useEmbed()
  const [collapsed, setCollapsed] = useLocalStorageState('dianwo.sidebar.collapsed', {
    defaultValue: false,
  })
  const mobile = useIsMobileViewport()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const sidebarCollapsed = mobile ? false : Boolean(collapsed)
  const showMobileMenuButton = mobile && (pathname === '/' || pathname === '/collections')
  const mainRef = useRef<HTMLElement>(null)
  useWindowDragRegion(!mobile)

  useEffect(() => {
    if (!isTauri() || !models || isIosDevice()) {
      return
    }
    let handled = false
    try {
      handled = window.localStorage.getItem(FIRST_ENTRY_KEY) === '1'
    } catch {
      return
    }
    if (handled) {
      return
    }
    try {
      window.localStorage.setItem(FIRST_ENTRY_KEY, '1')
    } catch {
      // Ignore storage failures and keep the settings modal closed.
      return
    }
    if (!models.spacy.available || !models.kokoro.available) {
      openSettings('models')
    }
  }, [models, openSettings])

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' })
    if (!embedded) {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
    setMobileMenuOpen(false)
  }, [embedded, pathname])

  useEffect(() => {
    if (!mobile) {
      return
    }
    const root = document.getElementById('root')
    root?.setAttribute('data-mobile-shell', 'true')
    return () => {
      root?.removeAttribute('data-mobile-shell')
    }
  }, [mobile])

  const closeMobileMenu = () => {
    setMobileMenuOpen(false)
  }

  const navigateTo = (href: string) => {
    if (mobile) {
      closeMobileMenu()
    }
    navigate(href)
  }

  const menuItems: AppSidebarNavItem[] = [
    {
      key: 'home',
      href: '/',
      label: t('nav.home'),
      icon: HouseNavIcon,
      active: pathname === '/',
    },
    {
      key: 'collections',
      href: '/collections',
      label: t('nav.collections'),
      icon: FolderNavIcon,
      active: pathname === '/collections' || pathname.startsWith('/collections/'),
    },
  ]

  const sidebarContent = (
    <AppSidebar
      collapsed={sidebarCollapsed}
      mobile={mobile}
      brand={<Logo />}
      collapsedBrand={<LogoIcon />}
      brandHref="/"
      onBrandClick={(event) => {
        event.preventDefault()
        if (mobile) {
          closeMobileMenu()
          navigate('/')
          return
        }
        if (sidebarCollapsed) {
          setCollapsed(false)
          return
        }
        navigate('/')
      }}
      onToggleCollapse={() => {
        if (mobile) {
          closeMobileMenu()
          return
        }
        setCollapsed(true)
      }}
      onClose={closeMobileMenu}
      navAriaLabel={t('nav.ariaLabel')}
      navItems={menuItems}
      onNavigate={navigateTo}
      onGithubClick={() => {
        if (mobile) {
          closeMobileMenu()
        }
        openUrl(DEFAULT_REPOSITORY_URL).catch(() => {
          window.open(DEFAULT_REPOSITORY_URL, '_blank', 'noopener,noreferrer')
        })
      }}
      settingsLabel={t('nav.settings')}
      onSettingsClick={() => {
        if (mobile) {
          closeMobileMenu()
        }
        openSettings()
      }}
      collapseLabel={t('nav.collapse')}
      expandLabel={t('nav.expand')}
      closeLabel={t('common.close')}
    />
  )

  return (
    <div
      className={s.Shell}
      data-collapse={!mobile && sidebarCollapsed ? '' : undefined}
      data-mobile={mobile ? '' : undefined}
      data-mobile-menu={showMobileMenuButton ? '' : undefined}
    >
      {mobile ? (
        <Drawer.Root direction="left" open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <Drawer.Portal>
            <Drawer.Overlay className={s.DrawerOverlay} />
            <Drawer.Content className={s.DrawerContent}>
              <aside className={s.DrawerSidebar}>{sidebarContent}</aside>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      ) : (
        <aside className={s.Sidebar}>{sidebarContent}</aside>
      )}

      {showMobileMenuButton && !mobileMenuOpen && (
        <button
          type="button"
          className={s.MobileExpand}
          onClick={() => setMobileMenuOpen(true)}
          title={t('nav.expand')}
          aria-label={t('nav.expand')}
        >
          <TextAlignStart />
        </button>
      )}

      <main ref={mainRef} className={s.Main}>
        <Outlet />
      </main>

      <SyncProgressToast />
    </div>
  )
}
