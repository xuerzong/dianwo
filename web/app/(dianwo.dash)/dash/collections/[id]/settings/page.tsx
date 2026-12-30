import type { Metadata } from 'next'
import type React from 'react'
import { notFound } from 'next/navigation'
import { ResourceCollectionSettings } from '@/components/ResourceCollectionSettings'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection } from '@/lib/db/queries/app'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '集合设置 — Dianwo 英语',
  description: '管理集合的名称和颜色。',
}

interface CollectionSettingsPageProps {
  params: Promise<{
    id: string
  }>
}

const Page: React.FC<CollectionSettingsPageProps> = async ({ params }) => {
  const { id } = await params
  const session = await getCurrentSession()
  if (!session) {
    notFound()
  }
  const collection = await queryAppCollection(session.id, id)
  if (!collection || !collection.editable) {
    notFound()
  }
  return <ResourceCollectionSettings collection={collection} afterDeleteHref="/collections" />
}

export default Page
