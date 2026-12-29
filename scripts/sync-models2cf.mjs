import { createHash, createHmac } from 'node:crypto'
import { createWriteStream, existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'

dayjs.extend(utc)

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const envFile = process.env.ENV_FILE?.trim() || join(root, '.env')
let envFileLoaded = false

if (existsSync(envFile)) {
  process.loadEnvFile(envFile)
  envFileLoaded = true
}

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim()
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim()
const bucket = process.env.R2_BUCKET?.trim()
const keyPrefix = 'dianwo/models'
const publicBase = 'https://cdn.xuerzong.com/dianwo/models'
const endpoint =
  process.env.R2_ENDPOINT?.trim() ||
  (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')

const log = (...args) => {
  console.log('[sync-models2cf]', ...args)
}

if (envFileLoaded) {
  log(`已加载环境变量文件 ${envFile}`)
}

const missing = [
  ['R2_ACCESS_KEY_ID', accessKeyId],
  ['R2_SECRET_ACCESS_KEY', secretAccessKey],
  ['R2_BUCKET', bucket],
  ['CLOUDFLARE_ACCOUNT_ID or R2_ENDPOINT', endpoint],
].filter(([, value]) => {
  return !value
})

if (missing.length > 0) {
  console.error(
    `[sync-models2cf] 缺少环境变量：${missing.map(([name]) => name).join(', ')}`
  )
  process.exit(1)
}

const endpointUrl = new URL(endpoint)
const host = endpointUrl.host

const formatSize = (bytes) => {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  } else if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  } else {
    return `${bytes} B`
  }
}

const sha256Hex = (value) => {
  return createHash('sha256').update(value).digest('hex')
}

const hmacSha256 = (key, value) => {
  return createHmac('sha256', key).update(value).digest()
}

const encodeRfc3986 = (value) => {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => {
    return `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  })
}

const putObject = async (key, body, contentType, cacheControl) => {
  const keyPath = key
    .split('/')
    .map((segment) => {
      return encodeRfc3986(segment)
    })
    .join('/')
  const basePath = endpointUrl.pathname.replace(/\/+$/, '')
  const canonicalUri = `${basePath}/${encodeRfc3986(bucket)}/${keyPath}`
  const url = `${endpointUrl.origin}${canonicalUri}`
  const payloadHash = sha256Hex(body)
  const amzDate = dayjs.utc().format('YYYYMMDDTHHmmss[Z]')
  const dateStamp = amzDate.slice(0, 8)
  const headerValues = {
    'cache-control': cacheControl,
    'content-type': contentType,
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  }
  const signedHeaderNames = Object.keys(headerValues).sort()
  const canonicalHeaders = signedHeaderNames
    .map((name) => {
      return `${name}:${headerValues[name].trim()}\n`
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
  const scope = `${dateStamp}/auto/s3/aws4_request`
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n')
  const signingKey = hmacSha256(
    hmacSha256(
      hmacSha256(hmacSha256(`AWS4${secretAccessKey}`, dateStamp), 'auto'),
      's3'
    ),
    'aws4_request'
  )
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex')
  const authorization = [
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}`,
    `SignedHeaders=${signedHeaders}`,
    `Signature=${signature}`,
  ].join(', ')

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      authorization,
      'cache-control': cacheControl,
      'content-type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    },
    body,
  })
  if (!response.ok) {
    const message = await response.text().catch(() => {
      return ''
    })
    throw new Error(`上传失败 ${response.status}: ${key}${message ? ` (${message})` : ''}`)
  }
  log(`已上传 ${key} (${formatSize(body.length ?? body.byteLength ?? 0)})`)
}

const downloadFile = async (url, destination) => {
  log(`下载 ${url}`)
  const response = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'dianwo-sync-models2cf' },
  })
  if (!response.ok || !response.body) {
    throw new Error(`下载失败 ${response.status}: ${url}`)
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(destination))
  const info = await stat(destination)
  log(`已下载 ${destination.split(/[\\/]/).pop()} (${formatSize(info.size)})`)
}

const spacyWheelName = 'en_core_web_sm-3.8.0-py3-none-any.whl'
const spacyWheelUrl =
  `https://github.com/explosion/spacy-models/releases/download/` +
  `en_core_web_sm-3.8.0/${spacyWheelName}`
const spacyWheelOverride = process.env.SPACY_WHEEL_PATH?.trim()

const kokoroReleaseUrl =
  'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1'

const files = [
  {
    name: 'kokoro-v1.0.fp16.onnx',
    candidates: [
      join(root, 'desktop/resources/kokoro/kokoro-v1.0.fp16.onnx'),
      join(root, 'models/kokoro/kokoro-v1.0.fp16.onnx'),
    ],
    downloadUrl: `${kokoroReleaseUrl}/kokoro-v1.0.fp16.onnx`,
  },
  {
    name: 'kokoro-v1.0.int8.onnx',
    candidates: [
      join(root, 'desktop/resources/kokoro/kokoro-v1.0.int8.onnx'),
      join(root, 'models/kokoro/kokoro-v1.0.int8.onnx'),
    ],
    downloadUrl: `${kokoroReleaseUrl}/kokoro-v1.0.int8.onnx`,
  },
  {
    name: 'voices-v1.0.bin',
    candidates: [
      join(root, 'desktop/resources/kokoro/voices-v1.0.bin'),
      join(root, 'models/kokoro/voices-v1.0.bin'),
    ],
    downloadUrl: `${kokoroReleaseUrl}/voices-v1.0.bin`,
  },
  {
    name: spacyWheelName,
    candidates: [
      spacyWheelOverride,
      join(root, 'desktop/resources/spacy', spacyWheelName),
      join(root, 'models/spacy', spacyWheelName),
    ].filter(Boolean),
    downloadUrl: spacyWheelUrl,
  },
]

const main = async () => {
  const tempDir = await mkdtemp(join(tmpdir(), 'dianwo-sync-models-'))
  try {
    for (const file of files) {
      let sourcePath = file.candidates.find((candidate) => {
        return existsSync(candidate)
      })
      if (!sourcePath) {
        if (!file.downloadUrl) {
          throw new Error(
            `找不到本地文件 ${file.name}，请检查 desktop/resources 或 models/ 目录`
          )
        }
        sourcePath = join(tempDir, file.name)
        await downloadFile(file.downloadUrl, sourcePath)
      }
      const info = await stat(sourcePath)
      log(`准备上传 ${file.name} (${formatSize(info.size)}) -> ${publicBase}/${file.name}`)
      const body = await readFile(sourcePath)
      await putObject(
        `${keyPrefix}/${file.name}`,
        body,
        'application/octet-stream',
        'public, max-age=31536000, immutable'
      )
    }
    log('模型同步完成')
    for (const file of files) {
      log(`${publicBase}/${file.name}`)
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(
    `[sync-models2cf] ${error instanceof Error ? error.message : String(error)}`
  )
  process.exit(1)
})
