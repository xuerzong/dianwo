import type React from 'react'
import { useEffect } from 'react'
import { useLocalStorageState } from 'ahooks'
import { BookOpen, Home, PanelLeftClose, Settings2 } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo, LogoIcon } from '@/components/Logo'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export const AppShell: React.FC = () => {
  const t = useTranslate()
  const { pathname } = useLocation()
  const { openSettings } = useSettingsModal()
  const isPractice = pathname.startsWith('/practice/')
  const [collapsed, setCollapsed] = useLocalStorageState('dianwo.sidebar.collapsed', {
    defaultValue: false,
  })

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])

  return (
    <div
      className={s.Shell}
      data-practice={isPractice ? '' : undefined}
      data-collapse={collapsed ? '' : undefined}
    >
      {!isPractice && (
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
            <NavLink to="/" end className={s.NavItem} title={t('nav.home')}>
              <Home size={19} className={s.NavIcon} />
              <span className={s.NavLabel}>{t('nav.home')}</span>
            </NavLink>
            <NavLink to="/library" className={s.NavItem} title={t('nav.library')}>
              <BookOpen size={19} className={s.NavIcon} />
              <span className={s.NavLabel}>{t('nav.library')}</span>
            </NavLink>
          </nav>

          <div className={s.Footer}>
            <button
              type="button"
              className={s.NavItem}
              onClick={() => openSettings('appearance')}
              title={t('nav.settings')}
              aria-label={t('nav.settings')}
            >
              <Settings2 size={19} className={s.NavIcon} />
              <span className={s.NavLabel}>{t('nav.settings')}</span>
            </button>
          </div>
        </aside>
      )}

      <main className={s.Main}>
        <Outlet />
      </main>
    </div>
  )
}
