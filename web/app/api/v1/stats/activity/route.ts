import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { queryAppActivityForYear } from '@/lib/server/db/queries/app'
import { parseInput, readQuery } from '@/lib/server/http'
import { AppActivityQuerySchema } from '@/lib/server/schema/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(AppActivityQuerySchema, readQuery(request))
    const activity = await queryAppActivityForYear(userId, query.year)
    return activity
  })
)
