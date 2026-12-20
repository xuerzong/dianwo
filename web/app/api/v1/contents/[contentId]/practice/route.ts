import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { recordAppContentPractice } from '@/lib/server/db/mutations/app'
import { parseInput, readJsonBody, readRouteParam } from '@/lib/server/http'
import { RecordAppContentPracticeRequestData } from '@/lib/schemas/app'

export const POST = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const userId = props.user.id
    const contentId = readRouteParam((await props.params).contentId)
    const data = parseInput(RecordAppContentPracticeRequestData, await readJsonBody(request))
    const content = await recordAppContentPractice(userId, contentId, data)
    return content
  })
)
