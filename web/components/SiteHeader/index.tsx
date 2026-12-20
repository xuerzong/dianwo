'use client'

import type React from 'react'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMutation, useQuery } from '@tanstack/react-query'
import { FoldersIcon, Menu, UserRound } from 'lucide-react'
import { LuDownload } from 'react-icons/lu'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@dianwo/ui'
import { fetchCurrentUser, signOut } from '@/services/auth'
import { LoginDialog } from '@/components/LoginDialog'
import ThemeToggle from '@/components/ThemeToggle'
import styles from './index.module.less'

interface SiteNavItem {
  href: string
  label: string
  Icon: React.ComponentType<{ className?: string }>
}

const NAV_ITEMS: SiteNavItem[] = [
  { href: '/download', label: '下载', Icon: LuDownload },
  { href: '/resources', label: '资源', Icon: FoldersIcon },
]

const isActivePath = (pathname: string, href: string): boolean => {
  if (href === '/') {
    return pathname === '/'
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

const SiteHeader: React.FC = () => {
  const pathname = usePathname() ?? '/'
  const [loginOpen, setLoginOpen] = useState(false)
  const userQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: fetchCurrentUser,
    retry: false,
  })
  const logoutMutation = useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      window.location.reload()
    },
  })
  const user = userQuery.data ?? null

  return (
    <header className={styles.Header}>
      <nav className={styles.Nav} aria-label="主导航">
        <div className={styles.Left}>
          <Link href="/" className={styles.Brand}>
            <img className={styles.BrandMark} src="/logo.svg" alt="" />
            <span>Dianwo 英语</span>
          </Link>
          <div className={styles.NavLinks}>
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
          </div>
        </div>
        <div className={styles.Actions}>
          {user ? (
            <>
              <span className={styles.UserName} title={user.email ?? user.name}>
                {user.name || user.email}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={styles.NavLink}
                loading={logoutMutation.isPending}
                onClick={() => {
                  logoutMutation.mutate()
                }}
              >
                退出
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              className={styles.NavLink}
              onClick={() => setLoginOpen(true)}
            >
              <UserRound />
              登录
            </Button>
          )}
          <ThemeToggle />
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
                  const Icon = item.Icon
                  return (
                    <DropdownMenuItem key={item.href} asChild>
                      <Link href={item.href} aria-current={active ? 'page' : undefined}>
                        <Icon />
                        {item.label}
                      </Link>
                    </DropdownMenuItem>
                  )
                })}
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
