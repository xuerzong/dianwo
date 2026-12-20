import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { parseInput, readJsonBody } from '@/lib/server/http'
import { AppLlmGenerateWordDetailsSchema } from '@/lib/server/schema/app-llm'
import { generateWordDetails } from '@/lib/server/services/app-llm'

export const POST = withBaseHandler(
  withAuthHandler(async (request) => {
    const data = parseInput(AppLlmGenerateWordDetailsSchema, await readJsonBody(request))
    const details = await generateWordDetails(data.word, data.kind, data.options)
    return details
  })
)
