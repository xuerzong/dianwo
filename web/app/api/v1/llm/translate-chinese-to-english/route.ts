import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import { parseInput, readJsonBody } from '@/lib/http'
import { TranslateChineseRequestData } from '@/lib/schemas/llm'
import { translateChineseToEnglish } from '@/lib/services/app-llm'

export const POST = withBaseHandler(
  withAuthHandler(async (request) => {
    const data = parseInput(TranslateChineseRequestData, await readJsonBody(request))
    const translation = await translateChineseToEnglish(data.text)
    return { translation }
  })
)
