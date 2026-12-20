import { notFound } from 'next/navigation'
import { ResourceCollectionView } from '@/components/ResourceCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection, queryCommunityContents } from '@/lib/server/db/queries/app'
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

  return (
    <ResourceCollectionView
      collection={collection}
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
