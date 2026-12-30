import type {
  AppCollectionResponseData,
  AppContentKind,
  AppContentResponseData,
} from '@/lib/schemas/app'
import {
  queryCommunityContents,
  queryHasJoinedCollection,
  queryUserCollectionIds,
} from '@/lib/db/queries/app'
import { queryUserById } from '@/lib/db/queries/user'
import { formatDisplayUserName } from '@/lib/utils/display'
import {
  parseResourceKinds,
  parseResourcePagination,
  parseResourceQuery,
} from '@/lib/resource-query'

export interface ResourceSearchParams {
  q?: string | string[]
  kinds?: string | string[]
  page?: string | string[]
  pageNo?: string | string[]
  pageSize?: string | string[]
}

export interface ResourceCollectionPageData {
  collection: AppCollectionResponseData
  ownerName: string | null
  ownerAvatar: string | null
  ownerAvatarSeed: string | null
  contents: AppContentResponseData[]
  query: string
  kinds: AppContentKind[]
  pageSize: number
  total: number
  joined: boolean
}

export const loadResourceCollectionPage = async (
  collection: AppCollectionResponseData,
  sessionId: string | null,
  search: ResourceSearchParams
): Promise<ResourceCollectionPageData> => {
  const query = parseResourceQuery(search.q) ?? ''
  const kinds = parseResourceKinds(search.kinds)
  const { pageSize, offset } = parseResourcePagination(search)
  const result = await queryCommunityContents(sessionId, {
    query: query || undefined,
    kinds: kinds.length > 0 ? kinds : undefined,
    collection_id: collection.id,
    limit: pageSize,
    offset,
  })

  const userCollectionIds = sessionId ? await queryUserCollectionIds(sessionId) : new Set<string>()
  const contents = result.items.map((item) => {
    return {
      ...item,
      collections: item.collections.filter((collection) => {
        return userCollectionIds.has(collection.id)
      }),
    }
  })

  const joined =
    sessionId && !collection.editable
      ? collection.role === 'member' || (await queryHasJoinedCollection(sessionId, collection.id))
      : false

  let ownerName: string | null = null
  let ownerAvatar: string | null = null
  let ownerAvatarSeed: string | null = null
  if (collection.owner_id) {
    const owner = await queryUserById(collection.owner_id)
    ownerName = formatDisplayUserName(owner?.name, collection.owner_id)
    ownerAvatar = owner?.image ?? null
    ownerAvatarSeed = owner?.id ?? collection.owner_id
  }

  return {
    collection,
    ownerName,
    ownerAvatar,
    ownerAvatarSeed,
    contents,
    query,
    kinds,
    pageSize,
    total: result.total,
    joined,
  }
}
