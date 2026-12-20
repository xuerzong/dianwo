import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { parseInput, readJsonBody } from '@/lib/server/http'
import { AppLlmTranslateChineseToEnglishSchema } from '@/lib/server/schema/app-llm'
import { translateChineseToEnglish } from '@/lib/server/services/app-llm'

export const POST = withBaseHandler(
  withAuthHandler(async (request) => {
    const data = parseInput(AppLlmTranslateChineseToEnglishSchema, await readJsonBody(request))
    const translation = await translateChineseToEnglish(data.text)
    return { translation }
  })
)
