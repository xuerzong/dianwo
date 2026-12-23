import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { IS_DEVELOPMENT } from '@/lib/constant/env'
import { ResponseError } from '@/lib/error/response'

export interface NextApiProps {
  params: Promise<Record<string, string | string[] | undefined>>
}

type WithBaseHandler = (req: NextRequest, props: NextApiProps) => Promise<unknown>

export const withBaseHandler =
  (handler: WithBaseHandler) =>
  async (req: NextRequest, props: NextApiProps): Promise<NextResponse> => {
    try {
      const response = await handler(req, props)
      return NextResponse.json(
        {
          code: 0,
          message: 'ok',
          data: response,
        },
        { status: 200 }
      )
    } catch (error: unknown) {
      if (IS_DEVELOPMENT) {
        console.log('BaseResponseError:', error)
      }

      const isResponseError = error instanceof ResponseError
      const status = isResponseError ? error.statusCode : 500
      const message = isResponseError ? error.message : '服务器错误，请稍后再试'

      return NextResponse.json({ code: -1, message }, { status })
    }
  }
