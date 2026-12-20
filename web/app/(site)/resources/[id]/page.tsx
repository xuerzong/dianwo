import { notFound } from 'next/navigation'
import { ResourceCollectionView } from '@/components/ResourceCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection, queryCommunityContents } from '@/lib/server/db/queries/app'
import { queryUserById } from '@/lib/server/db/queries/user'
import { fetchEnglishH5User } from '@/lib/server/english-h5'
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
    pageNo?: string | string[]
    pageSize?: string | string[]
  }>
}

const resourceDetailPage = async ({ params, searchParams }: ResourceDetailPageProps) => {
  const { id } = await params
  const search = await searchParams
  const session = await getCurrentSession()
  const collection = await queryAppCollection(session?.id ?? null, id)
  if (!collection) {
    notFound()
  }

  const query = parseResourceQuery(search.q) ?? ''
  const kinds = parseResourceKinds(search.kinds)
  const { pageNo, pageSize, offset } = parseResourcePagination(search)
  const result = await queryCommunityContents(null, {
    query: query || undefined,
    kinds: kinds.length > 0 ? kinds : undefined,
    collection_id: id,
    limit: pageSize,
    offset,
  })

  const contents = result.items.map(normalizeResourceContent)

  let ownerName: string | null = null
  let ownerAvatar: string | null = null
  let ownerAvatarSeed: string | null = null
  if (collection.owner_id) {
    const owner = await queryUserById(collection.owner_id)
    const profile = owner ? await fetchEnglishH5User(owner.unionId ?? owner.id) : null
    ownerName = profile?.name || owner?.name || `用户${collection.owner_id.slice(-4)}`
    ownerAvatar = profile?.avatar ?? null
    ownerAvatarSeed = profile?.id ?? owner?.unionId ?? owner?.id ?? collection.owner_id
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
      pageNo={pageNo}
      pageSize={pageSize}
      total={result.total}
    />
  )
}

export default resourceDetailPage
