import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { ResponseError } from '@/lib/error/response'
import { shareAppCollection } from '@/lib/server/db/mutations/app'
import { queryAppCollectionMembers } from '@/lib/server/db/queries/app'
import { parseInput, readJsonBody, readRouteParam } from '@/lib/server/http'
import { ShareAppCollectionRequestData } from '@/lib/schemas/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    const members = await queryAppCollectionMembers(userId, collectionId)
    if (!members) {
      throw new ResponseError('集合不存在。', 404)
    }
    return members
  })
)

export const POST = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    const data = parseInput(ShareAppCollectionRequestData, await readJsonBody(request))
    const member = await shareAppCollection(userId, collectionId, data)
    return member
  })
)
