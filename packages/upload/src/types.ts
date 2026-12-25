export type UploadProvider = 'oss' | 's3'

export type UploadBody = string | Uint8Array | ArrayBuffer

export interface BaseUploadConfig {
  bucket: string
  accessKeyId: string
  secretAccessKey: string
  publicBaseUrl?: string
}

export interface OssUploadConfig extends BaseUploadConfig {
  provider: 'oss'
  region: string
  endpoint?: string
}

export interface S3UploadConfig extends BaseUploadConfig {
  provider: 's3'
  endpoint: string
  region: string
  forcePathStyle: boolean
}

export type UploadConfig = OssUploadConfig | S3UploadConfig

export interface UploadObjectInput {
  key: string
  body: UploadBody
  contentType?: string
  cacheControl?: string
  contentDisposition?: string
}

export interface UploadResult {
  provider: UploadProvider
  bucket: string
  key: string
  url?: string
}

export interface Uploader {
  readonly provider: UploadProvider
  readonly bucket: string
  upload(input: UploadObjectInput): Promise<UploadResult>
}

export type UploadEnv = Record<string, string | undefined>

export class UploadNotConfiguredError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UploadNotConfiguredError'
  }
}

export class UploadError extends Error {
  status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'UploadError'
    this.status = status
  }
}
