import React from 'react'
import { useEffect } from 'react'
import { Slot } from 'radix-ui'
import { useLocalStorageState } from 'ahooks'
import { openUrl } from '@tauri-apps/plugin-opener'
import { PanelLeftClose, UserRound } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo, LogoIcon } from '@/components/Logo'
import { UserAvatar } from '@/components/UserAvatar'
import { Tooltip, TooltipProvider } from '@dianwo.co/ui'
import { useAuth } from '@/context/AuthContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { HouseIcon, FolderIcon, SettingsAltIcon } from '@coolicons/react/fill'
import { useTranslate } from '@/services/i18n'
import { GithubIcon } from '@/components/GithubIcon'
import s from './index.module.less'

const GITHUB_URL = 'https://github.com/xuerzong/dianwo-english'

interface SidebarTooltipProps {
  label: string
  collapsed: boolean
}

const SidebarTooltip: React.FC<React.PropsWithChildren<SidebarTooltipProps>> = ({
  label,
  collapsed,
  children,
}) => (collapsed ? <Tooltip content={label}>{children}</Tooltip> : <>{children}</>)

export const AppShell: React.FC = () => {
  const t = useTranslate()
  const { pathname } = useLocation()
  const { openSettings } = useSettingsModal()
  const { user } = useAuth()
  const accountLabel = user ? user.name || t('account.userName') : t('account.login')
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
      path: '/collections',
      label: t('nav.collections'),
      icon: FolderIcon,
    },
  ]

  return (
    <div className={s.Shell} data-collapse={collapsed ? '' : undefined}>
      <aside className={s.Sidebar}>
        <TooltipProvider delayDuration={250}>
          <div className={s.SidebarHeader}>
            <SidebarTooltip label={t('nav.expand')} collapsed={collapsed}>
              <Link
                to="/"
                className={s.Brand}
                onClick={(event) => {
                  if (collapsed) {
                    event.preventDefault()
                    setCollapsed(false)
                  }
                }}
                title={collapsed ? undefined : t('nav.home')}
                aria-label={collapsed ? t('nav.expand') : t('nav.home')}
              >
                {collapsed ? <LogoIcon /> : <Logo />}
              </Link>
            </SidebarTooltip>

            {!collapsed && (
              <button
                type="button"
                className={s.Toggle}
                onClick={() => setCollapsed(true)}
                title={t('nav.collapse')}
                aria-label={t('nav.collapse')}
              >
                <PanelLeftClose />
              </button>
            )}
          </div>

          <nav className={s.Nav} aria-label={t('nav.ariaLabel')}>
            {menus.map((menu) => (
              <SidebarTooltip key={menu.path} label={menu.label} collapsed={collapsed}>
                <NavLink
                  to={menu.path}
                  end={menu.path === '/'}
                  className={s.NavItem}
                  title={collapsed ? undefined : menu.label}
                >
                  <Slot.Root className={s.NavIcon}>{React.createElement(menu.icon)}</Slot.Root>
                  <span className={s.NavLabel}>{menu.label}</span>
                </NavLink>
              </SidebarTooltip>
            ))}
          </nav>

          <div className={s.Footer}>
            <SidebarTooltip label={accountLabel} collapsed={collapsed}>
              <button
                type="button"
                className={s.NavItem}
                onClick={() => openSettings('account')}
                title={collapsed ? undefined : accountLabel}
                aria-label={accountLabel}
              >
                {user ? (
                  <span className={s.NavAvatar}>
                    <UserAvatar seed={user.id} src={user.avatar} alt={accountLabel} />
                  </span>
                ) : (
                  <UserRound className={s.NavIcon} />
                )}
                <span className={s.NavLabel}>{accountLabel}</span>
              </button>
            </SidebarTooltip>
            <SidebarTooltip label="GitHub" collapsed={collapsed}>
              <button
                type="button"
                className={s.NavItem}
                onClick={() => {
                  openUrl(GITHUB_URL).catch(() => {
                    window.open(GITHUB_URL, '_blank', 'noopener,noreferrer')
                  })
                }}
                title={collapsed ? undefined : 'GitHub'}
                aria-label="GitHub"
              >
                <GithubIcon className={s.NavIcon} />
                <span className={s.NavLabel}>GitHub</span>
              </button>
            </SidebarTooltip>
            <SidebarTooltip label={t('nav.settings')} collapsed={collapsed}>
              <button
                type="button"
                className={s.NavItem}
                onClick={() => openSettings('appearance')}
                title={collapsed ? undefined : t('nav.settings')}
                aria-label={t('nav.settings')}
              >
                <SettingsAltIcon className={s.NavIcon} />
                <span className={s.NavLabel}>{t('nav.settings')}</span>
              </button>
            </SidebarTooltip>
          </div>
        </TooltipProvider>
      </aside>

      <main className={s.Main}>
        <Outlet />
      </main>
    </div>
  )
}
