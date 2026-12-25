import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { parseInput, readJsonBody } from '@/lib/http'
import { syncAppData } from '@/lib/db/mutations/sync'
import { SyncRequestSchema } from '@/lib/schemas/sync'

export const maxDuration = 60

export const POST = withBaseHandler(
  withAuthHandler(async (request, props) => {
    const data = parseInput(SyncRequestSchema, await readJsonBody(request))
    return syncAppData(props.user.id, data)
  })
)
