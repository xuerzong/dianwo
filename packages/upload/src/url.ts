import type { UploadConfig } from './types'

export const normalizeObjectKey = (key: string): string => {
  return key.replace(/^\/+/, '')
}

export const encodeObjectKey = (key: string): string => {
  return normalizeObjectKey(key)
    .split('/')
    .map((segment) => {
      return encodeURIComponent(segment).replace(/[!'()*]/g, (character) => {
        return `%${character.charCodeAt(0).toString(16).toUpperCase()}`
      })
    })
    .join('/')
}

export const buildUploadPublicUrl = (
  config: UploadConfig,
  key: string
): string | undefined => {
  if (!config.publicBaseUrl) {
    return undefined
  }
  return `${config.publicBaseUrl}/${encodeObjectKey(key)}`
}

export const getUploadTargetId = (config: UploadConfig): string => {
  if (config.provider === 'oss') {
    return `oss:${config.region}:${config.bucket}`
  }
  return `s3:${config.endpoint.replace(/\/+$/, '')}:${config.region}:${config.bucket}`
}
