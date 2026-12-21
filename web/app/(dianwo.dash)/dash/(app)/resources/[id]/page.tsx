import type React from 'react'
import { notFound, redirect } from 'next/navigation'
import { ResourceCollectionView } from '@/components/ResourceCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection } from '@/lib/db/queries/app'
import { loadResourceCollectionPage, type ResourceSearchParams } from '@/lib/resource-page'

export const dynamic = 'force-dynamic'

interface ResourceDetailPageProps {
  params: Promise<{
    id: string
  }>
  searchParams: Promise<ResourceSearchParams>
}

const Page: React.FC<ResourceDetailPageProps> = async ({ params, searchParams }) => {
  const { id } = await params
  const search = await searchParams
  const session = await getCurrentSession()
  const collection = await queryAppCollection(session?.id ?? null, id)
  if (!collection) {
    notFound()
  }
  if (!collection.editable && collection.share_id) {
    redirect(`/share/${encodeURIComponent(collection.share_id)}`)
  }
  if (!collection.editable && collection.owner_id) {
    notFound()
  }

  const page = await loadResourceCollectionPage(collection, session?.id ?? null, search)
  return <ResourceCollectionView {...page} />
}

export default Page
