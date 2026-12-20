import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { parseInput, readJsonBody } from '@/lib/server/http'
import { PreviewChunksRequestData } from '@/lib/schemas/chunker'
import { previewAppChunks } from '@/lib/server/services/app-chunker'

export const POST = withBaseHandler(
  withAuthHandler(async (request) => {
    const data = parseInput(PreviewChunksRequestData, await readJsonBody(request))
    const result = await previewAppChunks(data)
    return result
  })
)
