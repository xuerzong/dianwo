import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { createAppCollection } from '@/lib/server/db/mutations/app'
import { queryAppCollections } from '@/lib/server/db/queries/app'
import { parseInput, readJsonBody, readQuery } from '@/lib/server/http'
import { AppCollectionListQuerySchema, CreateAppCollectionSchema } from '@/lib/server/schema/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(AppCollectionListQuerySchema, readQuery(request))
    const collections = await queryAppCollections(userId, query)
    return collections
  })
)

export const POST = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const data = parseInput(CreateAppCollectionSchema, await readJsonBody(request))
    const collection = await createAppCollection(userId, data)
    return collection
  })
)
