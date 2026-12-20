import { ResourceCollectionsView } from '@/components/ResourceCollectionsView'
import { queryCommunityCollections } from '@/lib/server/db/queries/app'
import { parseResourcePagination, parseResourceQuery } from '@/lib/server/resource-query'

export const dynamic = 'force-dynamic'

interface ResourcesPageProps {
  searchParams: Promise<{
    q?: string | string[]
    pageNo?: string | string[]
    pageSize?: string | string[]
  }>
}

const resourcesPage = async ({ searchParams }: ResourcesPageProps) => {
  const params = await searchParams
  const query = parseResourceQuery(params.q) ?? ''
  const { pageNo, pageSize, offset } = parseResourcePagination(params)
  const result = await queryCommunityCollections(null, {
    query: query || undefined,
    limit: pageSize,
    offset,
  })

  return (
    <ResourceCollectionsView
      collections={result.items}
      query={query}
      pageNo={pageNo}
      pageSize={pageSize}
      total={result.total}
    />
  )
}

export default resourcesPage
