import type React from 'react'
import { DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import { PanelLeftClose, X } from 'lucide-react'
import { FolderIcon, HouseIcon, SettingsAltIcon } from '@coolicons/react/fill'
import { GithubIcon } from '../../components/GithubIcon'
import s from './index.module.less'

export interface AppSidebarNavItem {
  key: string
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  active?: boolean
  onClick?: () => void
}

export interface AppSidebarProps {
  collapsed?: boolean
  mobile?: boolean
  brand?: React.ReactNode
  collapsedBrand?: React.ReactNode
  brandHref?: string
  onBrandClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void
  onToggleCollapse?: () => void
  onClose?: () => void
  navAriaLabel?: string
  navItems: AppSidebarNavItem[]
  onNavigate?: (href: string) => void
  onGithubClick?: () => void
  settingsLabel?: string
  onSettingsClick?: () => void
  collapseLabel?: string
  expandLabel?: string
  closeLabel?: string
}

export const HouseNavIcon = HouseIcon
export const FolderNavIcon = FolderIcon

export const AppSidebar: React.FC<AppSidebarProps> = ({
  collapsed = false,
  mobile = false,
  brand,
  collapsedBrand,
  brandHref = '/',
  onBrandClick,
  onToggleCollapse,
  onClose,
  navAriaLabel = '主导航',
  navItems,
  onNavigate,
  onGithubClick,
  settingsLabel = '设置',
  onSettingsClick,
  collapseLabel = '收起侧边栏',
  expandLabel = '展开侧边栏',
  closeLabel = '关闭',
}) => {
  const handleNavigate = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!onNavigate) {
      return
    }
    event.preventDefault()
    onNavigate(href)
  }

  const handleBrandClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (onBrandClick) {
      onBrandClick(event)
    }
  }

  const handleGithubClick = () => {
    if (onGithubClick) {
      onGithubClick()
      return
    }
    window.open(DEFAULT_REPOSITORY_URL, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className={s.Sidebar} data-collapse={collapsed && !mobile ? '' : undefined}>
      <div className={s.SidebarHeader}>
        <a
          href={brandHref}
          className={s.Brand}
          onClick={handleBrandClick}
          title={collapsed ? undefined : navAriaLabel}
          aria-label={collapsed ? expandLabel : navAriaLabel}
        >
          {collapsed && !mobile ? (collapsedBrand ?? brand) : brand}
        </a>

        {mobile ? (
          <button
            type="button"
            className={s.Toggle}
            onClick={onClose}
            title={closeLabel}
            aria-label={closeLabel}
          >
            <X />
          </button>
        ) : (
          !collapsed &&
          onToggleCollapse && (
            <button
              type="button"
              className={s.Toggle}
              onClick={onToggleCollapse}
              title={collapseLabel}
              aria-label={collapseLabel}
            >
              <PanelLeftClose />
            </button>
          )
        )}
      </div>

      <nav className={s.Nav} aria-label={navAriaLabel}>
        {navItems.map((item) => {
          const Icon = item.icon
          if (item.onClick) {
            return (
              <button
                key={item.key}
                type="button"
                className={s.NavItem}
                aria-current={item.active ? 'page' : undefined}
                title={collapsed ? undefined : item.label}
                onClick={item.onClick}
              >
                <Icon className={s.NavIcon} />
                <span className={s.NavLabel}>{item.label}</span>
              </button>
            )
          }
          return (
            <a
              key={item.key}
              href={item.href}
              className={s.NavItem}
              aria-current={item.active ? 'page' : undefined}
              title={collapsed ? undefined : item.label}
              onClick={(event) => handleNavigate(event, item.href)}
            >
              <Icon className={s.NavIcon} />
              <span className={s.NavLabel}>{item.label}</span>
            </a>
          )
        })}
      </nav>

      <div className={s.Footer}>
        <button
          type="button"
          className={s.NavItem}
          onClick={handleGithubClick}
          title={collapsed ? undefined : 'GitHub'}
          aria-label="GitHub"
        >
          <GithubIcon className={s.NavIcon} />
          <span className={s.NavLabel}>GitHub</span>
        </button>

        {onSettingsClick && (
          <button
            type="button"
            className={s.NavItem}
            onClick={onSettingsClick}
            title={collapsed ? undefined : settingsLabel}
            aria-label={settingsLabel}
          >
            <SettingsAltIcon className={s.NavIcon} />
            <span className={s.NavLabel}>{settingsLabel}</span>
          </button>
        )}
      </div>
    </div>
  )
}
