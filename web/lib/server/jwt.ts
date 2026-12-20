import { jwtVerify } from 'jose'

export const verifyToken = async <T>(token: string): Promise<T | null> => {
  try {
    const secret = new TextEncoder().encode(process.env.AUTH_SECRET || 'this_is_an_auth_secret')
    const { payload } = await jwtVerify(token, secret)
    return payload as T
  } catch {
    return null
  }
}
