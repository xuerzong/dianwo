/// <reference path="./ali-oss.d.ts" />
import OSS from 'ali-oss'
import type { OssUploadConfig, UploadBody, UploadObjectInput, UploadResult, Uploader } from './types'
import { UploadError } from './types'

const CONTENT_TYPE = 'application/octet-stream'

const normalizeKey = (key: string): string => {
  const normalized = key.replace(/^\/+/, '')
  if (!normalized) {
    throw new UploadError('上传 key 不能为空。')
  }
  return normalized
}

const toBuffer = (body: UploadBody): Buffer => {
  if (typeof body === 'string') {
    return Buffer.from(body, 'utf8')
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(new Uint8Array(body))
  }
  return Buffer.from(body)
}

const buildPublicUrl = (config: OssUploadConfig, key: string): string | undefined => {
  if (!config.publicBaseUrl) {
    return undefined
  }
  const encoded = key
    .split('/')
    .map((segment) => {
      return encodeURIComponent(segment)
    })
    .join('/')
  return `${config.publicBaseUrl}/${encoded}`
}

export const createOssUploader = (config: OssUploadConfig): Uploader => {
  const client = new OSS({
    accessKeyId: config.accessKeyId,
    accessKeySecret: config.secretAccessKey,
    bucket: config.bucket,
    region: config.region,
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    secure: true,
    timeout: 120_000,
  })

  return {
    provider: 'oss',
    bucket: config.bucket,
    async upload(input: UploadObjectInput): Promise<UploadResult> {
      const key = normalizeKey(input.key)
      const body = toBuffer(input.body)
      const headers: Record<string, string> = {}
      if (input.cacheControl) {
        headers['Cache-Control'] = input.cacheControl
      }
      if (input.contentDisposition) {
        headers['Content-Disposition'] = input.contentDisposition
      }
      let result
      try {
        result = await client.put(key, body, {
          mime: input.contentType || CONTENT_TYPE,
          headers,
        })
      } catch (error) {
        throw new UploadError(
          `上传失败：${key}${error instanceof Error ? ` (${error.message})` : ''}`
        )
      }
      return {
        provider: 'oss',
        bucket: config.bucket,
        key,
        url: buildPublicUrl(config, key) ?? result.url,
      }
    },
  }
}
