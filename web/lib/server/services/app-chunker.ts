import type {
  PreviewChunksRequestData,
  PreviewChunksResponseData,
} from '@/lib/schemas/chunker'
import { ResponseError } from '@/lib/error/response'

interface ChunkerErrorPayload {
  detail?: unknown
  message?: unknown
}

const getChunkerBaseUrl = () => {
  const baseUrl = process.env.CHUNKER_BASE_URL
  if (!baseUrl) {
    throw new ResponseError('分词服务未配置。', 503)
  }
  return baseUrl.replace(/\/+$/, '')
}

const readErrorDetail = (data: ChunkerErrorPayload | null, status: number) => {
  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message
  }
  return `分词服务请求失败（${status}）`
}

export const previewAppChunks = async (
  payload: PreviewChunksRequestData
): Promise<PreviewChunksResponseData> => {
  const baseUrl = getChunkerBaseUrl()
  let response: Response
  try {
    response = await fetch(`${baseUrl}/preview_chunks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: payload.text,
        chunks: payload.chunks ?? null,
      }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'TimeoutError'
        ? '分词服务请求超时，请稍后重试。'
        : '无法连接分词服务，请稍后重试。'
    throw new ResponseError(message, 502)
  }

  const data = (await response.json().catch(() => null)) as
    (PreviewChunksResponseData & ChunkerErrorPayload) | ChunkerErrorPayload | null

  if (!response.ok) {
    const status =
      response.status === 422 || response.status === 400
        ? response.status
        : response.status === 503
          ? 503
          : 502
    throw new ResponseError(readErrorDetail(data, response.status), status)
  }

  if (!data || !('chunks' in data) || !('units' in data)) {
    throw new ResponseError('分词服务返回数据格式不正确。', 502)
  }

  return data as PreviewChunksResponseData
}
