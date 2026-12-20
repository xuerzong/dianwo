import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { parseInput, readJsonBody } from '@/lib/server/http'
import { GenerateWordDetailsRequestData } from '@/lib/schemas/llm'
import { generateWordDetails } from '@/lib/server/services/app-llm'

export const POST = withBaseHandler(
  withAuthHandler(async (request) => {
    const data = parseInput(GenerateWordDetailsRequestData, await readJsonBody(request))
    const details = await generateWordDetails(data.word, data.kind, data.options)
    return details
  })
)
