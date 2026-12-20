import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { ResponseError } from '@/lib/error/response'
import { deleteAppCollection, updateAppCollection } from '@/lib/server/db/mutations/app'
import { queryAppCollection } from '@/lib/server/db/queries/app'
import { parseInput, readJsonBody, readRouteParam } from '@/lib/server/http'
import { UpdateAppCollectionRequestData } from '@/lib/schemas/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    const collection = await queryAppCollection(userId, collectionId)
    if (!collection) {
      throw new ResponseError('集合不存在。', 404)
    }
    return collection
  })
)

export const PATCH = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    const data = parseInput(UpdateAppCollectionRequestData, await readJsonBody(request))
    const collection = await updateAppCollection(userId, collectionId, data)
    return collection
  })
)

export const DELETE = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    await deleteAppCollection(userId, collectionId)
    return null
  })
)
