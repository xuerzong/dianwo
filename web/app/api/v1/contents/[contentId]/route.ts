import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { ResponseError } from '@/lib/error/response'
import { deleteAppContent, updateAppContent } from '@/lib/server/db/mutations/app'
import { queryAppContent, queryAppContentReviews } from '@/lib/server/db/queries/app'
import { parseInput, readJsonBody, readRouteParam } from '@/lib/server/http'
import { UpdateAppContentRequestData } from '@/lib/schemas/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const contentId = readRouteParam((await props.params).contentId)
    const content = await queryAppContent(userId, contentId)
    if (!content) {
      throw new ResponseError('内容不存在。', 404)
    }
    const reviews = await queryAppContentReviews(userId, contentId, 20)
    return { ...content, reviews }
  })
)

export const PATCH = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const contentId = readRouteParam((await props.params).contentId)
    const data = parseInput(UpdateAppContentRequestData, await readJsonBody(request))
    const content = await updateAppContent(userId, contentId, data)
    return content
  })
)

export const DELETE = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const contentId = readRouteParam((await props.params).contentId)
    await deleteAppContent(userId, contentId)
    return null
  })
)
