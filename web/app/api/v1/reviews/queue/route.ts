import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { queryAppReviewQueue } from '@/lib/db/queries/app'
import { parseInput, readQuery } from '@/lib/http'
import { AppReviewQueueRequestData } from '@/lib/schemas/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(AppReviewQueueRequestData, readQuery(request))
    const items = await queryAppReviewQueue(userId, query)
    return items
  })
)
