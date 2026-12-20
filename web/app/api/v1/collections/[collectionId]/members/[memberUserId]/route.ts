import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { unshareAppCollection } from '@/lib/server/db/mutations/app'
import { readRouteParam } from '@/lib/server/http'

export const DELETE = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const params = await props.params
    const collectionId = readRouteParam(params.collectionId)
    const memberUserId = readRouteParam(params.memberUserId)
    await unshareAppCollection(userId, collectionId, memberUserId)
    return null
  })
)
