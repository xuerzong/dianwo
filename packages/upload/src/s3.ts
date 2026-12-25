import { createHash, createHmac } from 'node:crypto'
import type {
  S3UploadConfig,
  UploadBody,
  UploadObjectInput,
  UploadResult,
  Uploader,
} from './types'
import { UploadError } from './types'

const CONTENT_TYPE = 'application/octet-stream'

const encodeRfc3986 = (value: string): string => {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) => {
    return `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  })
}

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

const sha256Hex = (value: string | Buffer): string => {
  return createHash('sha256').update(value).digest('hex')
}

const hmacSha256 = (key: Buffer | string, value: string): Buffer => {
  return createHmac('sha256', key).update(value).digest()
}

const encodeKey = (key: string): string => {
  return key.split('/').map(encodeRfc3986).join('/')
}

const buildRequestUrl = (config: S3UploadConfig, key: string, encodedKey: string) => {
  const endpoint = new URL(config.endpoint)
  const basePath = endpoint.pathname.replace(/\/+$/, '')
  const pathStyle = config.forcePathStyle
  const canonicalUri = pathStyle
    ? `${basePath}/${encodeRfc3986(config.bucket)}/${encodedKey}`
    : `${basePath}/${encodedKey}`
  const host = pathStyle ? endpoint.host : `${config.bucket}.${endpoint.host}`
  const url = `${endpoint.protocol}//${host}${canonicalUri}`
  return { endpoint, host, canonicalUri, url }
}

const buildPublicUrl = (config: S3UploadConfig, key: string): string | undefined => {
  if (!config.publicBaseUrl) {
    return undefined
  }
  return `${config.publicBaseUrl}/${encodeKey(key)}`
}

export const createS3Uploader = (config: S3UploadConfig): Uploader => {
  return {
    provider: 's3',
    bucket: config.bucket,
    async upload(input: UploadObjectInput): Promise<UploadResult> {
      const key = normalizeKey(input.key)
      const body = toBuffer(input.body)
      const encodedKey = encodeKey(key)
      const { endpoint, host, canonicalUri, url } = buildRequestUrl(config, key, encodedKey)
      const contentType = input.contentType || CONTENT_TYPE
      const payloadHash = sha256Hex(body)
      const now = new Date()
      const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
      const dateStamp = amzDate.slice(0, 8)
      const headers: Record<string, string> = {
        'cache-control': input.cacheControl || 'public, max-age=3600',
        'content-type': contentType,
        host,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
      }
      if (input.contentDisposition) {
        headers['content-disposition'] = input.contentDisposition
      }
      const signedHeaderNames = Object.keys(headers).sort()
      const canonicalHeaders = signedHeaderNames
        .map((name) => {
          return `${name}:${headers[name].trim()}\n`
        })
        .join('')
      const signedHeaders = signedHeaderNames.join(';')
      const canonicalRequest = [
        'PUT',
        canonicalUri,
        '',
        canonicalHeaders,
        signedHeaders,
        payloadHash,
      ].join('\n')
      const scope = `${dateStamp}/${config.region}/s3/aws4_request`
      const stringToSign = [
        'AWS4-HMAC-SHA256',
        amzDate,
        scope,
        sha256Hex(canonicalRequest),
      ].join('\n')
      const signingKey = hmacSha256(
        hmacSha256(
          hmacSha256(hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp), config.region),
          's3'
        ),
        'aws4_request'
      )
      const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex')
      const authorization = [
        `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}`,
        `SignedHeaders=${signedHeaders}`,
        `Signature=${signature}`,
      ].join(', ')

      const requestHeaders: Record<string, string> = {
        authorization,
        'cache-control': headers['cache-control'],
        'content-type': headers['content-type'],
        'x-amz-content-sha256': headers['x-amz-content-sha256'],
        'x-amz-date': headers['x-amz-date'],
      }
      if (headers['content-disposition']) {
        requestHeaders['content-disposition'] = headers['content-disposition']
      }

      let response: Response
      try {
        response = await fetch(url, {
          method: 'PUT',
          headers: requestHeaders,
          body: body as unknown as BodyInit,
        })
      } catch (error) {
        throw new UploadError(
          `上传失败：${key}${error instanceof Error ? ` (${error.message})` : ''}`
        )
      }
      if (!response.ok) {
        const text = await response.text().catch(() => '')
        throw new UploadError(
          `上传失败 ${response.status}: ${key}${text ? ` (${text})` : ''}`,
          response.status
        )
      }
      return {
        provider: 's3',
        bucket: config.bucket,
        key,
        url: buildPublicUrl(config, key) ?? `${endpoint.origin}${canonicalUri}`,
      }
    },
  }
}
