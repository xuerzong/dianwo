'use client'

import type React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  SiteLayout as UISiteLayout,
  type SiteLayoutActiveNav,
  type SiteLayoutLinkProps,
} from '@dianwo.co/ui/layouts'
import { useTheme } from '@/context/ThemeContext'
import { APP_URL, docsUrl, repositoryUrl, SITE_URL } from '@/lib/site'

const SiteLink: React.FC<SiteLayoutLinkProps> = ({ href, ...props }) => {
  return <Link href={href} {...props} />
}

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  const pathname = usePathname() ?? '/'
  const { theme, setTheme } = useTheme()
  const activeNav: SiteLayoutActiveNav | null =
    pathname === docsUrl || pathname.startsWith(`${docsUrl}/`) ? 'docs' : null

  return (
    <UISiteLayout
      brandHref={SITE_URL}
      resourcesHref={`${APP_URL}/resources`}
      docsHref={docsUrl}
      downloadHref="/download"
      loginHref={`${APP_URL}/login`}
      repositoryUrl={repositoryUrl}
      activeNav={activeNav}
      theme={theme}
      onThemeChange={setTheme}
      linkComponent={SiteLink}
    >
      {children}
    </UISiteLayout>
  )
}

export default Layout
