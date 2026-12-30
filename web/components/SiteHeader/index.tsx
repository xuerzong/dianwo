'use client'

import type React from 'react'
import { Suspense, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { LogOut, Menu, Settings, UserRound } from 'lucide-react'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  GithubIcon,
  toast,
  UserAvatar,
} from '@dianwo.co/ui'
import { signOut } from '@/services/auth'
import { useAuthMeQuery } from '@/hooks/queries/useAuthMeQuery'
import BrandLogo from '@/components/BrandLogo'
import { LoginDialog } from '@/components/LoginDialog'
import { SiteHeaderSearch } from '@/components/SiteHeaderSearch'
import ThemeToggle from '@/components/ThemeToggle'
import styles from './index.module.less'

interface SiteNavItem {
  href: string
  label: string
}

const docsUrl = 'https://docs.dianwo.cc'
const repositoryUrl = 'https://github.com/xuerzong/dianwo'

const NAV_ITEMS: SiteNavItem[] = [{ href: '/resources', label: '资源' }]

const isActivePath = (pathname: string, href: string): boolean => {
  if (href === '/') {
    return pathname === '/'
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

const SiteHeader: React.FC = () => {
  const pathname = usePathname() ?? '/'
  const [loginOpen, setLoginOpen] = useState(false)
  const userQuery = useAuthMeQuery()
  const logoutMutation = useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      toast.success('已退出登录')
      window.location.reload()
    },
  })
  const user = userQuery.data ?? null

  return (
    <header className={styles.Header}>
      <nav className={styles.Nav} aria-label="主导航">
        <div className={styles.Left}>
          <Link href="/" className={styles.Brand} aria-label="Dianwo 英语">
            <BrandLogo className={styles.BrandLogo} />
          </Link>
          <div className={styles.NavLinks}>
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href)
              return (
                <Button
                  key={item.href}
                  asChild
                  variant={active ? 'soft' : 'ghost'}
                  size="sm"
                  className={styles.NavLink}
                >
                  <Link href={item.href} aria-current={active ? 'page' : undefined}>
                    {item.label}
                  </Link>
                </Button>
              )
            })}
            <Button asChild variant="ghost" size="sm" className={styles.NavLink}>
              <a href={docsUrl}>文档</a>
            </Button>
          </div>
          <Suspense fallback={<div className={styles.SearchFallback} />}>
            <SiteHeaderSearch />
          </Suspense>
        </div>
        <div className={styles.Actions}>
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={styles.UserMenuTrigger}
                  aria-label="用户菜单"
                  title={user.email ?? user.name}
                >
                  <UserAvatar
                    seed={user.id}
                    src={user.avatar}
                    alt={user.name || user.email || ''}
                    className={styles.UserAvatar}
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/users/${encodeURIComponent(user.id)}`}>
                    <UserRound />
                    我的
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`/users/${encodeURIComponent(user.id)}/settings`}>
                    <Settings />
                    设置
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="danger"
                  disabled={logoutMutation.isPending}
                  onSelect={() => {
                    logoutMutation.mutate()
                  }}
                >
                  <LogOut />
                  登出
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <a
            href={repositoryUrl}
            target="_blank"
            rel="noreferrer"
            className={styles.IconLink}
            aria-label="GitHub"
            title="GitHub"
          >
            <GithubIcon className={styles.ActionIcon} />
          </a>
          <ThemeToggle />
          <Button asChild size="sm">
            <Link href="/download">下载</Link>
          </Button>
          {!user && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.NavLink}
              onClick={() => setLoginOpen(true)}
            >
              登录
            </Button>
          )}
          <div className={styles.MobileMenu}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="sm" icon aria-label="导航菜单">
                  <Menu className={styles.MobileMenuIcon} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {NAV_ITEMS.map((item) => {
                  const active = isActivePath(pathname, item.href)
                  return (
                    <DropdownMenuItem key={item.href} asChild>
                      <Link href={item.href} aria-current={active ? 'page' : undefined}>
                        {item.label}
                      </Link>
                    </DropdownMenuItem>
                  )
                })}
                <DropdownMenuItem asChild>
                  <a href={docsUrl}>文档</a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </nav>
      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </header>
  )
}

export default SiteHeader
