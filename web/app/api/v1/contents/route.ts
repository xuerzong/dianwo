import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { createAppContent } from '@/lib/server/db/mutations/app'
import { queryAppContents } from '@/lib/server/db/queries/app'
import { parseInput, readJsonBody, readQuery } from '@/lib/server/http'
import { ListAppContentsRequestData, CreateAppContentRequestData } from '@/lib/schemas/app'

export const GET = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const query = parseInput(ListAppContentsRequestData, readQuery(request))
    const contents = await queryAppContents(userId, query)
    return contents
  })
)

export const POST = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const data = parseInput(CreateAppContentRequestData, await readJsonBody(request))
    const content = await createAppContent(userId, data)
    return content
  })
)
