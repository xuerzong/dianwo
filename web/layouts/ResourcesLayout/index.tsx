'use client'

import type React from 'react'
import Link from 'next/link'
import { DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import { resolveSiteUrl } from '@dianwo.co/utils'
import { SiteLayout, type SiteLayoutLinkProps } from '@dianwo.co/ui/layouts'
import { useTheme } from '@/context/ThemeContext'
import { useAuthMeQuery } from '@/hooks/queries/useAuthMeQuery'
import styles from './index.module.less'

const DOCS_SITE_URL = resolveSiteUrl(
  process.env.NEXT_PUBLIC_BASE_URL,
  process.env.NODE_ENV === 'development' ? 'http://localhost:9900' : undefined
)

const REPOSITORY_URL = DEFAULT_REPOSITORY_URL

const SiteLink: React.FC<SiteLayoutLinkProps> = ({ href, ...props }) => {
  return <Link href={href} {...props} />
}

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { theme, setTheme } = useTheme()
  const userQuery = useAuthMeQuery()
  const user = userQuery.data
    ? {
        id: userQuery.data.id,
        name: userQuery.data.name,
        avatar: userQuery.data.avatar,
      }
    : null

  return (
    <SiteLayout
      brandHref={DOCS_SITE_URL}
      resourcesHref="/resources"
      docsHref={`${DOCS_SITE_URL}/docs`}
      downloadHref={`${DOCS_SITE_URL}/download`}
      loginHref="/login"
      accountHref="/settings/account"
      repositoryUrl={REPOSITORY_URL}
      activeNav="resources"
      theme={theme}
      onThemeChange={setTheme}
      user={user}
      linkComponent={SiteLink}
    >
      <div className={styles.Page}>
        <main className={styles.Main}>{children}</main>
      </div>
    </SiteLayout>
  )
}

export default Layout
