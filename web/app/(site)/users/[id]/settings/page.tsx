import type { Metadata } from 'next'
import type React from 'react'
import { notFound } from 'next/navigation'
import { UserSettingsView } from '@/components/UserSettingsView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryUserById, queryUserByUnionId } from '@/lib/server/db/queries/user'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '用户设置 — Dianwo 英语',
  description: '管理你的 Dianwo 英语账号信息和访问令牌。',
}

interface UserSettingsPageProps {
  params: Promise<{
    id: string
  }>
}

const UserSettingsPage: React.FC<UserSettingsPageProps> = async ({ params }) => {
  const { id } = await params
  const session = await getCurrentSession()
  if (!session) {
    notFound()
  }
  const localUser = (await queryUserById(id)) ?? (await queryUserByUnionId(id))
  if (!localUser || localUser.id !== session.id) {
    notFound()
  }
  const displayName = localUser.name || session.name || `用户${localUser.id.slice(-4)}`
  const email = localUser.email?.endsWith('@phone.local') ? null : localUser.email

  return (
    <UserSettingsView
      initialUser={{
        id: localUser.id,
        name: displayName,
        email,
        phoneNumber: localUser.phoneNumber ?? null,
        avatar: localUser.image ?? null,
      }}
    />
  )
}

export default UserSettingsPage
