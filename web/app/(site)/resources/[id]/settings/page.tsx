import type { Metadata } from 'next'
import type React from 'react'
import { notFound } from 'next/navigation'
import { ResourceCollectionSettings } from '@/components/ResourceCollectionSettings'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection } from '@/lib/server/db/queries/app'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '集合设置 — Dianwo 英语',
  description: '管理公开集合的名称、颜色和可见性。',
}

interface ResourceSettingsPageProps {
  params: Promise<{
    id: string
  }>
}

const ResourceSettingsPage: React.FC<ResourceSettingsPageProps> = async ({ params }) => {
  const { id } = await params
  const session = await getCurrentSession()
  if (!session) {
    notFound()
  }
  const collection = await queryAppCollection(session.id, id)
  if (!collection || !collection.editable) {
    notFound()
  }
  return <ResourceCollectionSettings collection={collection} />
}

export default ResourceSettingsPage
