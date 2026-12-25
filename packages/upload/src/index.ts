import { resolveUploadConfig } from './config'
import { createOssUploader } from './oss'
import { createS3Uploader } from './s3'
import type { UploadConfig, UploadEnv, UploadObjectInput, UploadResult, Uploader } from './types'

export * from './types'
export { detectUploadProvider, resolveUploadConfig } from './config'
export { buildUploadPublicUrl, encodeObjectKey, getUploadTargetId, normalizeObjectKey } from './url'

export interface CreateUploaderOptions {
  env?: UploadEnv
  config?: UploadConfig
}

export const createUploader = (options: CreateUploaderOptions = {}): Uploader => {
  const config = options.config ?? resolveUploadConfig(options.env ?? process.env)
  if (config.provider === 'oss') {
    return createOssUploader(config)
  }
  return createS3Uploader(config)
}

export const uploadObject = async (
  input: UploadObjectInput,
  options: CreateUploaderOptions = {}
): Promise<UploadResult> => {
  return createUploader(options).upload(input)
}
