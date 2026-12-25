import type {
  OssUploadConfig,
  S3UploadConfig,
  UploadConfig,
  UploadEnv,
  UploadProvider,
} from './types'
import { UploadNotConfiguredError } from './types'

const read = (env: UploadEnv, ...keys: string[]): string => {
  for (const key of keys) {
    const value = env[key]?.trim()
    if (value) {
      return value
    }
  }
  return ''
}

const normalizeProvider = (value: string): UploadProvider | null => {
  const normalized = value.trim().toLowerCase()
  if (normalized === 'oss' || normalized === 'aliyun' || normalized === 'aliyun-oss') {
    return 'oss'
  }
  if (normalized === 's3' || normalized === 'r2' || normalized === 'cloudflare-r2') {
    return 's3'
  }
  return null
}

const readPublicBaseUrl = (env: UploadEnv): string | undefined => {
  const value = read(env, 'UPLOAD_PUBLIC_BASE_URL', 'CDN_PUBLIC_BASE_URL')
  return value ? value.replace(/\/+$/, '') : undefined
}

const readOssConfig = (env: UploadEnv): OssUploadConfig | null => {
  const accessKeyId = read(env, 'ALI_OSS_ACCESS_KEY_ID')
  const secretAccessKey = read(env, 'ALI_OSS_ACCESS_KEY_SECRET')
  const bucket = read(env, 'ALI_OSS_BUCKET')
  const region = read(env, 'ALI_OSS_REGION')
  if (!accessKeyId || !secretAccessKey || !bucket || !region) {
    return null
  }
  const endpoint = read(env, 'ALI_OSS_ENDPOINT') || undefined
  return {
    provider: 'oss',
    accessKeyId,
    secretAccessKey,
    bucket,
    region,
    endpoint,
    publicBaseUrl: readPublicBaseUrl(env),
  }
}

export const readS3Config = (env: UploadEnv): S3UploadConfig | null => {
  const accessKeyId = read(env, 'S3_ACCESS_KEY_ID', 'R2_ACCESS_KEY_ID')
  const secretAccessKey = read(env, 'S3_SECRET_ACCESS_KEY', 'R2_SECRET_ACCESS_KEY')
  const bucket = read(env, 'S3_BUCKET', 'R2_BUCKET')
  const endpoint =
    read(env, 'S3_ENDPOINT', 'R2_ENDPOINT') ||
    (() => {
      const accountId = read(env, 'CLOUDFLARE_ACCOUNT_ID')
      return accountId ? `https://${accountId}.r2.cloudflarestorage.com` : ''
    })()
  if (!accessKeyId || !secretAccessKey || !bucket || !endpoint) {
    return null
  }
  const region = read(env, 'S3_REGION', 'AWS_REGION', 'R2_REGION') || 'auto'
  const forcePathStyleRaw = read(env, 'S3_FORCE_PATH_STYLE').toLowerCase()
  const forcePathStyle =
    forcePathStyleRaw === 'true' ||
    forcePathStyleRaw === '1' ||
    forcePathStyleRaw === ''
      ? true
      : false
  return {
    provider: 's3',
    accessKeyId,
    secretAccessKey,
    bucket,
    endpoint,
    region,
    forcePathStyle,
    publicBaseUrl: readPublicBaseUrl(env),
  }
}

export const detectUploadProvider = (env: UploadEnv = process.env): UploadProvider | null => {
  const explicit = normalizeProvider(read(env, 'UPLOAD_PROVIDER'))
  if (explicit) {
    return explicit
  }
  if (readOssConfig(env)) {
    return 'oss'
  }
  if (readS3Config(env)) {
    return 's3'
  }
  return null
}

export const resolveUploadConfig = (env: UploadEnv = process.env): UploadConfig => {
  const explicitRaw = read(env, 'UPLOAD_PROVIDER')
  const explicit = normalizeProvider(explicitRaw)
  if (explicitRaw && !explicit) {
    throw new UploadNotConfiguredError(
      `UPLOAD_PROVIDER 无效：${explicitRaw}，可选值为 oss、s3 或 r2。`
    )
  }
  if (explicit === 'oss') {
    const config = readOssConfig(env)
    if (!config) {
      throw new UploadNotConfiguredError(
        '阿里云 OSS 配置不完整，需要 ALI_OSS_ACCESS_KEY_ID、ALI_OSS_ACCESS_KEY_SECRET、ALI_OSS_BUCKET、ALI_OSS_REGION。'
      )
    }
    return config
  }
  if (explicit === 's3') {
    const config = readS3Config(env)
    if (!config) {
      throw new UploadNotConfiguredError(
        'S3/R2 配置不完整，需要 S3_ACCESS_KEY_ID（或 R2_ACCESS_KEY_ID）、S3_SECRET_ACCESS_KEY（或 R2_SECRET_ACCESS_KEY）、S3_BUCKET（或 R2_BUCKET），以及 S3_ENDPOINT/R2_ENDPOINT/CLOUDFLARE_ACCOUNT_ID。'
      )
    }
    return config
  }
  const oss = readOssConfig(env)
  if (oss) {
    return oss
  }
  const s3 = readS3Config(env)
  if (s3) {
    return s3
  }
  throw new UploadNotConfiguredError(
    '未配置上传服务：请配置 ALI_OSS_* 或 S3/R2 相关环境变量，也可以通过 UPLOAD_PROVIDER 显式指定。'
  )
}
