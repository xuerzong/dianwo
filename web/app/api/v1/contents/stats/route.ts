import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { queryAppContentStats } from '@/lib/server/db/queries/app'
import { parseInput, readQuery } from '@/lib/server/http'
import { AppContentStatsRequestData } from '@/lib/schemas/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(AppContentStatsRequestData, readQuery(request))
    const stats = await queryAppContentStats(userId, query.kind)
    return stats
  })
)
