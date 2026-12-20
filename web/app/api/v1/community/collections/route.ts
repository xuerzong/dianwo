import { withBaseHandler } from '@/lib/middleware/base'
import { queryCommunityCollections } from '@/lib/server/db/queries/app'
import { parseInput, readQuery } from '@/lib/server/http'
import { CommunityListQuerySchema } from '@/lib/server/schema/community'

export const GET = withBaseHandler(async (request) => {
  const query = parseInput(CommunityListQuerySchema, readQuery(request))
  const result = await queryCommunityCollections(null, query)
  return result
})
