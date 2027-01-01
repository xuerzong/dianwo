'use client'

import type React from 'react'
import { DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import type { IconType } from 'react-icons'
import {
  LuBookOpen,
  LuCheck,
  LuDownload,
  LuLibrary,
  LuMenu,
  LuMonitor,
  LuMoon,
  LuSun,
} from 'react-icons/lu'
import { BrandLogo } from '../../components/BrandLogo'
import { Button } from '../../components/Button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/DropdownMenu'
import { GithubIcon } from '../../components/GithubIcon'
import { UserAvatar } from '../../components/UserAvatar'
import s from './index.module.less'

export type SiteLayoutActiveNav = 'resources' | 'docs'

export type SiteLayoutTheme = 'light' | 'dark' | 'system'

export interface SiteLayoutUser {
  id: string
  name: string
  avatar?: string | null
}

export interface SiteLayoutLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string
}

export type SiteLayoutLinkComponent = React.ComponentType<SiteLayoutLinkProps>

export interface SiteLayoutProps {
  brandHref: string
  resourcesHref: string
  docsHref: string
  downloadHref: string
  loginHref: string
  accountHref?: string
  repositoryUrl?: string
  activeNav?: SiteLayoutActiveNav | null
  theme?: SiteLayoutTheme
  onThemeChange?: (theme: SiteLayoutTheme) => void
  user?: SiteLayoutUser | null
  linkComponent?: SiteLayoutLinkComponent
}

interface SiteLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string
  linkComponent?: SiteLayoutLinkComponent
}

interface SiteThemeToggleProps {
  theme: SiteLayoutTheme
  onThemeChange: (theme: SiteLayoutTheme) => void
}

interface NavItem {
  key: SiteLayoutActiveNav
  label: string
  href: string
}

interface ThemeOption {
  value: SiteLayoutTheme
  label: string
  Icon: IconType
}

const THEME_OPTIONS: ThemeOption[] = [
  { value: 'light', label: '浅色', Icon: LuSun },
  { value: 'dark', label: '深色', Icon: LuMoon },
  { value: 'system', label: '跟随系统', Icon: LuMonitor },
]

const isExternalHref = (href: string): boolean => {
  return /^https?:\/\//i.test(href)
}

const SiteLink: React.FC<React.PropsWithChildren<SiteLinkProps>> = ({
  href,
  linkComponent,
  children,
  ...rest
}) => {
  if (!linkComponent || isExternalHref(href)) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    )
  }
  const LinkComponent = linkComponent
  return (
    <LinkComponent href={href} {...rest}>
      {children}
    </LinkComponent>
  )
}

const SiteThemeToggle: React.FC<SiteThemeToggleProps> = ({ theme, onThemeChange }) => {
  const currentOption = THEME_OPTIONS.find((option) => option.value === theme) ?? THEME_OPTIONS[2]
  const CurrentIcon = currentOption.Icon

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={s.ThemeTrigger}
          aria-label="切换主题"
          title={`切换主题（当前${currentOption.label}）`}
        >
          <CurrentIcon className={s.ThemeIcon} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {THEME_OPTIONS.map((option) => {
          const OptionIcon = option.Icon
          const active = option.value === theme
          return (
            <DropdownMenuItem
              key={option.value}
              onSelect={() => {
                onThemeChange(option.value)
              }}
            >
              <OptionIcon className={s.MenuIcon} />
              <span className={s.MenuLabel}>{option.label}</span>
              {active && <LuCheck className={s.Check} />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const SiteLayout: React.FC<React.PropsWithChildren<SiteLayoutProps>> = ({
  children,
  brandHref,
  resourcesHref,
  docsHref,
  downloadHref,
  loginHref,
  accountHref,
  repositoryUrl = DEFAULT_REPOSITORY_URL,
  activeNav = null,
  theme,
  onThemeChange,
  user = null,
  linkComponent,
}) => {
  const navItems: NavItem[] = [
    { key: 'resources', label: '资源', href: resourcesHref },
    { key: 'docs', label: '文档', href: docsHref },
  ]

  return (
    <div className={s.Shell}>
      <header className={s.Header}>
        <nav className={s.Nav} aria-label="主导航">
          <div className={s.Left}>
            <SiteLink
              href={brandHref}
              className={s.HeaderBrand}
              aria-label="Dianwo 英语"
              linkComponent={linkComponent}
            >
              <BrandLogo className={s.BrandLogo} />
            </SiteLink>
            <div className={s.NavLinks}>
              {navItems.map((item) => {
                const active = activeNav === item.key
                return (
                  <Button
                    key={item.key}
                    asChild
                    variant={active ? 'soft' : 'ghost'}
                    size="sm"
                    className={s.NavLink}
                  >
                    <SiteLink
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      linkComponent={linkComponent}
                    >
                      {item.label}
                    </SiteLink>
                  </Button>
                )
              })}
            </div>
          </div>
          <div className={s.Actions}>
            <a
              href={repositoryUrl}
              target="_blank"
              rel="noreferrer"
              className={s.IconLink}
              aria-label="GitHub"
              title="GitHub"
            >
              <GithubIcon className={s.ActionIcon} />
            </a>
            {theme && onThemeChange ? (
              <SiteThemeToggle theme={theme} onThemeChange={onThemeChange} />
            ) : null}
            <Button asChild size="sm">
              <SiteLink href={downloadHref} linkComponent={linkComponent}>
                下载
              </SiteLink>
            </Button>
            {user ? (
              <SiteLink
                href={accountHref ?? loginHref}
                className={s.AccountButton}
                aria-label={user.name}
                title={user.name}
                linkComponent={linkComponent}
              >
                <span className={s.AccountAvatar}>
                  <UserAvatar seed={user.id} src={user.avatar ?? null} alt={user.name} />
                </span>
              </SiteLink>
            ) : (
              <Button asChild variant="ghost" size="sm" className={s.NavLink}>
                <SiteLink href={loginHref} linkComponent={linkComponent}>
                  登录
                </SiteLink>
              </Button>
            )}
            <div className={s.MobileMenu}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" icon aria-label="导航菜单">
                    <LuMenu className={s.MobileMenuIcon} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {navItems.map((item) => {
                    const active = activeNav === item.key
                    return (
                      <DropdownMenuItem key={item.key} asChild>
                        <SiteLink
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          linkComponent={linkComponent}
                        >
                          {item.label}
                        </SiteLink>
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </nav>
      </header>
      <div className={s.Content}>{children}</div>
      <footer className={s.Footer}>
        <div className={s.Inner}>
          <div className={s.FooterBrand}>
            <img src="/logo.svg" alt="" />
            <span>Dianwo 英语</span>
            <span className={s.Year}>© 2026</span>
          </div>
          <div className={s.Links}>
            <SiteLink href={downloadHref} className={s.Link} linkComponent={linkComponent}>
              <LuDownload />
              下载
            </SiteLink>
            <SiteLink href={resourcesHref} className={s.Link} linkComponent={linkComponent}>
              <LuLibrary />
              资源
            </SiteLink>
            <SiteLink href={docsHref} className={s.Link} linkComponent={linkComponent}>
              <LuBookOpen />
              文档
            </SiteLink>
            <a href={repositoryUrl} target="_blank" rel="noreferrer" className={s.Link}>
              <GithubIcon />
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
