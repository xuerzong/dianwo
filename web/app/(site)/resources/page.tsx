import type React from 'react'
import { ResourceCollectionsView } from '@/components/ResourceCollectionsView'
import { queryCommunityCollections } from '@/lib/server/db/queries/app'
import { parseResourcePagination, parseResourceQuery } from '@/lib/server/resource-query'

export const dynamic = 'force-dynamic'

interface ResourcesPageProps {
  searchParams: Promise<{
    q?: string | string[]
    page?: string | string[]
    pageNo?: string | string[]
    pageSize?: string | string[]
  }>
}

const Page: React.FC<ResourcesPageProps> = async ({ searchParams }) => {
  const params = await searchParams
  const query = parseResourceQuery(params.q) ?? ''
  const { pageSize, offset } = parseResourcePagination(params)
  const result = await queryCommunityCollections(null, {
    query: query || undefined,
    limit: pageSize,
    offset,
  })

  return (
    <ResourceCollectionsView
      collections={result.items}
      query={query}
      pageSize={pageSize}
      total={result.total}
    />
  )
}

export default Page
