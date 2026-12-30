import type { Metadata } from 'next'
import type React from 'react'
import { notFound, redirect } from 'next/navigation'
import { ResourceCollectionView } from '@/components/ResourceCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection } from '@/lib/db/queries/app'
import { loadResourceCollectionPage, type ResourceSearchParams } from '@/lib/resource-page'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '集合详情 — Dianwo 英语',
  description: '查看集合中的学习内容。',
}

interface CollectionDetailPageProps {
  params: Promise<{
    id: string
  }>
  searchParams: Promise<ResourceSearchParams>
}

const Page: React.FC<CollectionDetailPageProps> = async ({ params, searchParams }) => {
  const { id } = await params
  const search = await searchParams
  const session = await getCurrentSession()
  if (!session) {
    redirect('/login')
  }
  const collection = await queryAppCollection(session.id, id)
  if (!collection) {
    notFound()
  }

  const page = await loadResourceCollectionPage(collection, session.id, search)
  return <ResourceCollectionView {...page} settingsBasePath="/collections" />
}

export default Page
