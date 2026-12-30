'use client'

import type React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  SiteLayout as UISiteLayout,
  type SiteLayoutActiveNav,
  type SiteLayoutLinkProps,
  type SiteLayoutUser,
} from '@dianwo.co/ui/layouts'
import { useTheme } from '@/context/ThemeContext'
import { APP_URL, docsUrl, repositoryUrl, SITE_URL } from '@/lib/site'

interface CurrentUserResponse {
  user: SiteLayoutUser | null
}

const SiteLink: React.FC<SiteLayoutLinkProps> = ({ href, ...props }) => {
  return <Link href={href} {...props} />
}

const fetchCurrentUser = async (): Promise<SiteLayoutUser | null> => {
  const response = await fetch('/api/auth/me', {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  if (!response.ok) {
    return null
  }
  const data = (await response.json()) as CurrentUserResponse
  return data.user ?? null
}

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  const pathname = usePathname() ?? '/'
  const { theme, setTheme } = useTheme()
  const userQuery = useQuery({
    queryKey: ['docs', 'auth', 'me'],
    queryFn: fetchCurrentUser,
    retry: false,
  })
  const activeNav: SiteLayoutActiveNav | null =
    pathname === docsUrl || pathname.startsWith(`${docsUrl}/`) ? 'docs' : null

  return (
    <UISiteLayout
      brandHref={SITE_URL}
      resourcesHref={`${APP_URL}/resources`}
      docsHref={docsUrl}
      downloadHref="/download"
      loginHref={`${APP_URL}/login`}
      accountHref={`${APP_URL}/settings/account`}
      repositoryUrl={repositoryUrl}
      activeNav={activeNav}
      theme={theme}
      onThemeChange={setTheme}
      user={userQuery.data ?? null}
      linkComponent={SiteLink}
    >
      {children}
    </UISiteLayout>
  )
}

export default Layout
