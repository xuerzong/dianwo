import type { Metadata } from 'next'
import type React from 'react'
import { notFound } from 'next/navigation'
import { UserProfileView } from '@/components/UserProfileView'
import { getCurrentSession } from '@/lib/auth/session'
import { fetchEnglishH5User } from '@/lib/server/english-h5'
import { queryUserById, queryUserByUnionId } from '@/lib/server/db/queries/user'
import { queryUserOwnedCollections } from '@/lib/server/db/queries/app'
import { parseResourcePagination } from '@/lib/server/resource-query'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '用户主页 — Dianwo 英语',
  description: '查看用户公开分享的英语学习集合。',
}

interface UserPageProps {
  params: Promise<{
    id: string
  }>
  searchParams: Promise<{
    pageNo?: string | string[]
    pageSize?: string | string[]
  }>
}

const formatDate = (value: string): string => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

const UserPage: React.FC<UserPageProps> = async ({ params, searchParams }) => {
  const { id } = await params
  const queryParams = await searchParams
  const userId = id.trim()
  if (!userId) {
    notFound()
  }

  const localUser = (await queryUserById(userId)) ?? (await queryUserByUnionId(userId))
  if (!localUser) {
    notFound()
  }

  const session = await getCurrentSession()
  const isOwner = session?.id === localUser.id
  const { pageNo, pageSize, offset } = parseResourcePagination(queryParams)
  const [profile, result] = await Promise.all([
    fetchEnglishH5User(localUser.unionId ?? localUser.id),
    queryUserOwnedCollections(
      localUser.id,
      {
        limit: pageSize,
        offset,
      },
      isOwner
    ),
  ])

  const displayName = profile?.name || localUser.name || `用户${localUser.id.slice(-4)}`
  const joinedAt = profile?.createdAt ? formatDate(profile.createdAt) : ''

  return (
    <UserProfileView
      userId={id}
      userName={displayName}
      avatarSeed={profile?.id ?? localUser.unionId ?? localUser.id}
      userAvatar={profile?.avatar ?? null}
      joinedAt={joinedAt}
      isOwner={isOwner}
      collections={result.items}
      pageNo={pageNo}
      pageSize={pageSize}
      total={result.total}
    />
  )
}

export default UserPage
