import type { Metadata } from 'next'
import type React from 'react'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { Loader } from '@dianwo.co/ui/loader'
import { ResourceCollectionView } from '@/components/ResourceCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollectionByShareId } from '@/lib/db/queries/app'
import { loadResourceCollectionPage, type ResourceSearchParams } from '@/lib/resource-page'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '加入集合 — Dianwo 英语',
  description: '查看分享的英语学习集合并加入我的集合。',
}

interface SharePageProps {
  params: Promise<{
    shareId: string
  }>
  searchParams: Promise<ResourceSearchParams>
}

const SharePageContent: React.FC<SharePageProps> = async ({ params, searchParams }) => {
  const { shareId } = await params
  const search = await searchParams
  const session = await getCurrentSession()
  const collection = await queryAppCollectionByShareId(session?.id ?? null, shareId)
  if (!collection) {
    notFound()
  }

  const page = await loadResourceCollectionPage(collection, session?.id ?? null, search)
  return <ResourceCollectionView {...page} />
}

const Page: React.FC<SharePageProps> = (props) => {
  return (
    <Suspense fallback={<Loader />}>
      <SharePageContent {...props} />
    </Suspense>
  )
}

export default Page
