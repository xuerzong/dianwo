import React from 'react'
import { useEffect } from 'react'
import { Slot } from 'radix-ui'
import { useLocalStorageState } from 'ahooks'
import { openUrl } from '@tauri-apps/plugin-opener'
import { PanelLeftClose } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo, LogoIcon } from '@/components/Logo'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { HouseIcon, BookIcon, FolderIcon, SettingsAltIcon } from '@coolicons/react/fill'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'
import { GithubIcon } from '../GithubIcon'

const GITHUB_URL = 'https://github.com/xuerzong/dianwo-desktop'

export const AppShell: React.FC = () => {
  const t = useTranslate()
  const { pathname } = useLocation()
  const { openSettings } = useSettingsModal()
  const [collapsed, setCollapsed] = useLocalStorageState('dianwo.sidebar.collapsed', {
    defaultValue: false,
  })

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])

  const menus = [
    {
      path: '/',
      label: t('nav.home'),
      icon: HouseIcon,
    },
    {
      path: '/library',
      label: t('nav.library'),
      icon: BookIcon,
    },
    {
      path: '/collections',
      label: t('nav.collections'),
      icon: FolderIcon,
    },
  ]

  return (
    <div className={s.Shell} data-collapse={collapsed ? '' : undefined}>
      <aside className={s.Sidebar}>
        <div className={s.SidebarHeader}>
          <Link
            to="/"
            className={s.Brand}
            onClick={(event) => {
              if (collapsed) {
                event.preventDefault()
                setCollapsed(false)
              }
            }}
            title={collapsed ? t('nav.expand') : t('nav.home')}
            aria-label={collapsed ? t('nav.expand') : t('nav.home')}
          >
            {collapsed ? <LogoIcon size={2.5} /> : <Logo size={2.5} />}
          </Link>

          {!collapsed && (
            <button
              type="button"
              className={s.Toggle}
              onClick={() => setCollapsed(true)}
              title={t('nav.collapse')}
              aria-label={t('nav.collapse')}
            >
              <PanelLeftClose size={18} />
            </button>
          )}
        </div>

        <nav className={s.Nav} aria-label={t('nav.ariaLabel')}>
          {menus.map((menu) => (
            <NavLink key={menu.path} to={menu.path} end className={s.NavItem} title={menu.label}>
              <Slot.Root className={s.NavIcon}>{React.createElement(menu.icon)}</Slot.Root>
              <span className={s.NavLabel}>{menu.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className={s.Footer}>
          <button
            type="button"
            className={s.NavItem}
            onClick={() => {
              openUrl(GITHUB_URL).catch(() => {
                window.open(GITHUB_URL, '_blank', 'noopener,noreferrer')
              })
            }}
            title="GitHub"
            aria-label="GitHub"
          >
            <GithubIcon className={s.NavIcon} />
            <span className={s.NavLabel}>GitHub</span>
          </button>
          <button
            type="button"
            className={s.NavItem}
            onClick={() => openSettings('appearance')}
            title={t('nav.settings')}
            aria-label={t('nav.settings')}
          >
            <SettingsAltIcon className={s.NavIcon} />
            <span className={s.NavLabel}>{t('nav.settings')}</span>
          </button>
        </div>
      </aside>

      <main className={s.Main}>
        <Outlet />
      </main>
    </div>
  )
}
