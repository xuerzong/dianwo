import { withBaseHandler } from '@/lib/middleware/base'
import { queryCommunityContents } from '@/lib/server/db/queries/app'
import { parseInput, readQuery } from '@/lib/server/http'
import { CommunityContentListQuerySchema } from '@/lib/server/schema/community'

export const GET = withBaseHandler(async (request) => {
  const query = parseInput(CommunityContentListQuerySchema, readQuery(request))
  const result = await queryCommunityContents(null, query)
  return result
})
