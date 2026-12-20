import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { queryAppContentStats } from '@/lib/server/db/queries/app'
import { parseInput, readQuery } from '@/lib/server/http'
import { AppContentStatsQuerySchema } from '@/lib/server/schema/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(AppContentStatsQuerySchema, readQuery(request))
    const stats = await queryAppContentStats(userId, query.kind)
    return stats
  })
)
