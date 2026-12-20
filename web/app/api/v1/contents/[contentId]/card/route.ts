import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import {
  addAppContentCard,
  deleteAppContentCard,
  upsertAppContentCard,
} from '@/lib/server/db/mutations/app'
import { parseInput, readJsonBody, readRouteParam } from '@/lib/server/http'
import { AppCardInputSchema } from '@/lib/server/schema/app'

export const POST = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const contentId = readRouteParam((await props.params).contentId)
    const content = await addAppContentCard(userId, contentId)
    return content
  })
)

export const PUT = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const contentId = readRouteParam((await props.params).contentId)
    const data = parseInput(AppCardInputSchema, await readJsonBody(request))
    const content = await upsertAppContentCard(userId, contentId, data)
    return content
  })
)

export const DELETE = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const contentId = readRouteParam((await props.params).contentId)
    await deleteAppContentCard(userId, contentId)
    return null
  })
)
