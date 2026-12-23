import type { Metadata } from 'next'
import type React from 'react'
import { notFound } from 'next/navigation'
import { UserSettingsView } from '@/components/UserSettingsView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryUserByIdOrUnionId } from '@/lib/db/queries/user'
import { displayEmail, formatDisplayUserName } from '@/lib/utils/display'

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

const Page: React.FC<UserSettingsPageProps> = async ({ params }) => {
  const { id } = await params
  const session = await getCurrentSession()
  if (!session) {
    notFound()
  }
  const localUser = await queryUserByIdOrUnionId(id)
  if (!localUser || localUser.id !== session.id) {
    notFound()
  }

  return (
    <UserSettingsView
      initialUser={{
        id: localUser.id,
        name: formatDisplayUserName(localUser.name, localUser.id, session.name),
        email: displayEmail(localUser.email),
        phoneNumber: localUser.phoneNumber ?? null,
        avatar: localUser.image ?? null,
      }}
    />
  )
}

export default Page
