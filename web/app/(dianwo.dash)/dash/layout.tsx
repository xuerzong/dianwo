import type React from 'react'
import DashboardLayout from '@/layouts/DashboardLayout'
import SiteLayout from '@/layouts/SiteLayout'
import { getCurrentSession } from '@/lib/auth/session'
import { queryUserById } from '@/lib/db/queries/user'
import { formatDisplayUserName } from '@/lib/utils/display'

const Layout: React.FC<React.PropsWithChildren> = async ({ children }) => {
  const session = await getCurrentSession()
  const localUser = session ? await queryUserById(session.id) : null
  const user = session
    ? {
        id: session.id,
        name: formatDisplayUserName(localUser?.name ?? session.name, session.id),
        avatar: localUser?.image ?? null,
      }
    : null

  return (
    <SiteLayout>
      <DashboardLayout user={user}>{children}</DashboardLayout>
    </SiteLayout>
  )
}

export default Layout
