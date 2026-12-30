import type { Metadata } from 'next'
import type React from 'react'
import { notFound, redirect } from 'next/navigation'
import { SettingsPage } from '@/components/SettingsPage'
import { UserSettingsView } from '@/components/UserSettingsView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryUserById } from '@/lib/db/queries/user'
import { displayEmail, formatDisplayUserName } from '@/lib/utils/display'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '令牌 — Dianwo 英语',
  description: '管理你的 Dianwo 英语访问令牌。',
}

const Page: React.FC = async () => {
  const session = await getCurrentSession()
  if (!session) {
    redirect('/login')
  }
  const localUser = await queryUserById(session.id)
  if (!localUser) {
    notFound()
  }

  return (
    <SettingsPage title="令牌" description="管理访问令牌">
      <UserSettingsView
        embedded
        initialTab="tokens"
        showMenu={false}
        initialUser={{
          id: localUser.id,
          name: formatDisplayUserName(localUser.name, localUser.id, session.name),
          email: displayEmail(localUser.email),
          phoneNumber: localUser.phoneNumber ?? null,
          avatar: localUser.image ?? null,
        }}
      />
    </SettingsPage>
  )
}

export default Page
