import type { NextRequest } from 'next/server'
import { getCurrentSession } from '@/lib/auth/session'
import type { SessionUser } from '@/lib/auth/types'
import { ResponseError } from '@/lib/error/response'
import type { NextApiProps } from './base'

export type AuthHandlerContext = NextApiProps & {
  user: SessionUser
}

type AuthHandler = (req: NextRequest, context: AuthHandlerContext) => Promise<unknown>

export const withAuthHandler =
  (handler: AuthHandler) => async (req: NextRequest, props: NextApiProps) => {
    const user = await getCurrentSession()

    if (!user) {
      throw new ResponseError('未登录', 401)
    }

    return handler(req, { ...props, user })
  }
