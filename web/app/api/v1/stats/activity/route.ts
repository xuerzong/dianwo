import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { queryAppActivityForYear } from '@/lib/server/db/queries/app'
import { parseInput, readQuery } from '@/lib/server/http'
import { AppActivityRequestData } from '@/lib/schemas/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(AppActivityRequestData, readQuery(request))
    const activity = await queryAppActivityForYear(userId, query.year)
    return activity
  })
)
