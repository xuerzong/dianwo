import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { parseInput, readJsonBody } from '@/lib/server/http'
import { AppLlmTranslateSentenceSchema } from '@/lib/server/schema/app-llm'
import { translateSentence } from '@/lib/server/services/app-llm'

export const POST = withBaseHandler(
  withAuthHandler(async (request) => {
    const data = parseInput(AppLlmTranslateSentenceSchema, await readJsonBody(request))
    const result = await translateSentence(data.text, data.chunks)
    return result
  })
)
