import type { Metadata } from 'next'
import type React from 'react'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { Loader } from '@dianwo.co/ui/loader'
import { ResourceCollectionView } from '@/components/ResourceCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import {
  queryAppCollectionByShareId,
  queryCommunityContents,
  queryHasJoinedCollection,
} from '@/lib/server/db/queries/app'
import { queryUserById } from '@/lib/server/db/queries/user'
import {
  normalizeResourceContent,
  parseResourceKinds,
  parseResourcePagination,
  parseResourceQuery,
} from '@/lib/server/resource-query'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '加入集合 — Dianwo 英语',
  description: '查看分享的英语学习集合并加入我的集合。',
}

interface SharePageProps {
  params: Promise<{
    shareId: string
  }>
  searchParams: Promise<{
    q?: string | string[]
    kinds?: string | string[]
    page?: string | string[]
    pageNo?: string | string[]
    pageSize?: string | string[]
  }>
}

const SharePageContent: React.FC<SharePageProps> = async ({ params, searchParams }) => {
  const { shareId } = await params
  const search = await searchParams
  const session = await getCurrentSession()
  const collection = await queryAppCollectionByShareId(session?.id ?? null, shareId)
  if (!collection) {
    notFound()
  }

  const query = parseResourceQuery(search.q) ?? ''
  const kinds = parseResourceKinds(search.kinds)
  const { pageSize, offset } = parseResourcePagination(search)
  const result = await queryCommunityContents(session?.id ?? null, {
    query: query || undefined,
    kinds: kinds.length > 0 ? kinds : undefined,
    collection_id: collection.id,
    limit: pageSize,
    offset,
  })

  const contents = result.items.map(normalizeResourceContent)
  const joined =
    session && !collection.editable
      ? collection.role === 'member' || (await queryHasJoinedCollection(session.id, collection.id))
      : false

  let ownerName: string | null = null
  let ownerAvatar: string | null = null
  let ownerAvatarSeed: string | null = null
  if (collection.owner_id) {
    const owner = await queryUserById(collection.owner_id)
    ownerName = owner?.name || `用户${collection.owner_id.slice(-4)}`
    ownerAvatar = owner?.image ?? null
    ownerAvatarSeed = owner?.id ?? collection.owner_id
  }

  return (
    <ResourceCollectionView
      collection={collection}
      ownerName={ownerName}
      ownerAvatar={ownerAvatar}
      ownerAvatarSeed={ownerAvatarSeed}
      contents={contents}
      query={query}
      kinds={kinds}
      pageSize={pageSize}
      total={result.total}
      joined={joined}
    />
  )
}

const Page: React.FC<SharePageProps> = (props) => {
  return (
    <Suspense fallback={<Loader />}>
      <SharePageContent {...props} />
    </Suspense>
  )
}

export default Page
