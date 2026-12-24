import type { z } from 'zod'
import { badRequestError } from '@/lib/error/response'

export const parseInput = <T extends z.ZodType>(schema: T, input: unknown): z.infer<T> => {
  const result = schema.safeParse(input)
  if (!result.success) {
    const issue = result.error.issues[0]
    const path = issue?.path?.length ? `${issue.path.join('.')}：` : ''
    throw badRequestError(`${path}${issue?.message ?? '参数不正确'}`)
  }
  return result.data
}

export const readJsonBody = async (request: Request): Promise<unknown> => {
  const text = await request.text()
  if (!text) {
    return {}
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw badRequestError('请求体不是有效的 JSON。')
  }
}

export const readJsonRecord = async (request: Request): Promise<Record<string, unknown>> => {
  try {
    const parsed = await readJsonBody(request)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    return parsed as Record<string, unknown>
  } catch {
    return {}
  }
}

export const readStringField = (body: Record<string, unknown>, key: string): string => {
  const value = body[key]
  return typeof value === 'string' ? value.trim() : ''
}

export const readQuery = (request: Request): Record<string, string> => {
  const url = new URL(request.url)
  const query: Record<string, string> = {}
  url.searchParams.forEach((value, key) => {
    if (!(key in query)) {
      query[key] = value
    }
  })
  return query
}

export const readRouteParam = (value: string | string[] | undefined): string => {
  if (typeof value === 'string' && value.length > 0) {
    return value
  }
  if (Array.isArray(value) && value[0]) {
    return value[0]
  }
  throw badRequestError('缺少路径参数。')
}
