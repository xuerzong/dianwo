import type React from 'react'
import { notFound, redirect } from 'next/navigation'
import { ResourceCollectionView } from '@/components/ResourceCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import {
  queryAppCollection,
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

interface ResourceDetailPageProps {
  params: Promise<{
    id: string
  }>
  searchParams: Promise<{
    q?: string | string[]
    kinds?: string | string[]
    page?: string | string[]
    pageNo?: string | string[]
    pageSize?: string | string[]
  }>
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

  const query = parseResourceQuery(search.q) ?? ''
  const kinds = parseResourceKinds(search.kinds)
  const { pageSize, offset } = parseResourcePagination(search)
  const result = await queryCommunityContents(session?.id ?? null, {
    query: query || undefined,
    kinds: kinds.length > 0 ? kinds : undefined,
    collection_id: id,
    limit: pageSize,
    offset,
  })

  const contents = result.items.map(normalizeResourceContent)
  const joined =
    session && !collection.editable
      ? collection.role === 'member' || (await queryHasJoinedCollection(session.id, id))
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

export default Page
