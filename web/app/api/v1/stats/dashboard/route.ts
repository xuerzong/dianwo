import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { queryAppDashboardStats } from '@/lib/server/db/queries/app'
import { parseInput, readQuery } from '@/lib/server/http'
import { AppDashboardQuerySchema } from '@/lib/server/schema/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(AppDashboardQuerySchema, readQuery(request))
    const stats = await queryAppDashboardStats(userId, query.days)
    return stats
  })
)
