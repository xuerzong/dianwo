import { createHash, createHmac } from 'node:crypto'
import { createWriteStream, existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import {
  DEFAULT_GITHUB_API_URL,
  DEFAULT_GITHUB_OWNER,
  DEFAULT_GITHUB_REPO,
  DEFAULT_RELEASE_CDN_URL,
} from '../packages/constants/src/site.ts'

dayjs.extend(utc)

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const envFile = process.env.ENV_FILE?.trim() || join(root, '.env')
let envFileLoaded = false

if (existsSync(envFile)) {
  process.loadEnvFile(envFile)
  envFileLoaded = true
}

const repo = process.env.GITHUB_REPO?.trim() || `${DEFAULT_GITHUB_OWNER}/${DEFAULT_GITHUB_REPO}`
const tag = process.env.RELEASE_TAG?.trim()
const githubToken = process.env.GITHUB_TOKEN?.trim()
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim()
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim()
const bucket = process.env.R2_BUCKET?.trim()
const publicBase = DEFAULT_RELEASE_CDN_URL
const keyPrefix = 'dianwo'
const endpoint =
  process.env.R2_ENDPOINT?.trim() ||
  (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')

const log = (...args) => {
  console.log('[sync2cf]', ...args)
}

if (envFileLoaded) {
  log(`已加载环境变量文件 ${envFile}`)
}
log(githubToken ? '已配置 GITHUB_TOKEN' : '未配置 GITHUB_TOKEN')

const missing = [
  ['R2_ACCESS_KEY_ID', accessKeyId],
  ['R2_SECRET_ACCESS_KEY', secretAccessKey],
  ['R2_BUCKET', bucket],
  ['CLOUDFLARE_ACCOUNT_ID or R2_ENDPOINT', endpoint],
].filter(([, value]) => {
  return !value
})

if (missing.length > 0) {
  console.error(`[sync2cf] 缺少环境变量：${missing.map(([name]) => name).join(', ')}`)
  process.exit(1)
}

const objectKey = (name) => {
  return `${keyPrefix}/${name}`
}

const endpointUrl = new URL(endpoint)
const host = endpointUrl.host
const githubApi = `${DEFAULT_GITHUB_API_URL}/repos/${repo}`

const githubHeaders = (accept = 'application/vnd.github+json') => {
  const headers = {
    Accept: accept,
    'User-Agent': 'dianwo-sync2cf',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`
  }
  return headers
}

const readGithubError = async (response) => {
  const text = await response.text().catch(() => {
    return ''
  })
  try {
    const data = JSON.parse(text)
    if (data && typeof data.message === 'string') {
      return data.message
    }
  } catch {
    // Not JSON, fall through to plain text.
  }
  return text.slice(0, 200)
}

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
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n')
  const signingKey = hmacSha256(
    hmacSha256(hmacSha256(hmacSha256(`AWS4${secretAccessKey}`, dateStamp), 'auto'), 's3'),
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

const fetchAssetResponse = async (asset) => {
  const url = asset.url || `${githubApi}/releases/assets/${asset.id}`
  const response = await fetch(url, {
    redirect: 'follow',
    headers: githubHeaders('application/octet-stream'),
  })
  if (!response.ok) {
    const message = await readGithubError(response)
    throw new Error(
      `下载资源失败 ${response.status}: ${asset.name ?? url}${message ? ` (${message})` : ''}`
    )
  }
  return response
}

const downloadAsset = async (asset, destination) => {
  log(`下载 ${asset.name}`)
  const response = await fetchAssetResponse(asset)
  if (!response.body) {
    throw new Error(`下载失败：${asset.name} 响应为空`)
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(destination))
  const info = await stat(destination)
  log(`已下载 ${basename(destination)} (${formatSize(info.size)})`)
}

const downloadUrl = async (url, destination) => {
  log(`下载 ${url}`)
  const response = await fetch(url, {
    redirect: 'follow',
    headers: githubHeaders('application/octet-stream'),
  })
  if (!response.ok || !response.body) {
    const message = response.ok ? '' : await readGithubError(response)
    throw new Error(`下载失败 ${response.status}: ${url}${message ? ` (${message})` : ''}`)
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(destination))
  const info = await stat(destination)
  log(`已下载 ${basename(destination)} (${formatSize(info.size)})`)
}

const findReleaseFromList = async (predicate) => {
  const response = await fetch(`${githubApi}/releases?per_page=100`, {
    headers: githubHeaders(),
  })
  if (!response.ok) {
    return null
  }
  const releases = await response.json()
  if (!Array.isArray(releases)) {
    return null
  }
  return releases.find(predicate) ?? null
}

const fetchRelease = async () => {
  if (tag) {
    log(`读取 Release ${tag}`)
    const response = await fetch(`${githubApi}/releases/tags/${encodeURIComponent(tag)}`, {
      headers: githubHeaders(),
    })
    if (response.ok) {
      return response.json()
    }
    if (githubToken) {
      const found = await findReleaseFromList((release) => {
        return release.tag_name === tag
      })
      if (found) {
        return found
      }
    }
    if (response.status === 404) {
      throw new Error(`找不到 Release ${tag}，或当前 token 无权访问该仓库`)
    }
    const message = await readGithubError(response)
    throw new Error(`读取 Release ${tag} 失败 ${response.status}${message ? `: ${message}` : ''}`)
  }

  log('读取最新 Release')
  const response = await fetch(`${githubApi}/releases/latest`, {
    headers: githubHeaders(),
  })
  if (response.ok) {
    return response.json()
  }
  if (response.status === 404) {
    if (githubToken) {
      const draft = await findReleaseFromList((release) => {
        return release.draft
      })
      if (draft) {
        throw new Error(
          `没有已发布的 Release，最新的是草稿 ${draft.tag_name}；请先发布，或使用 RELEASE_TAG=${draft.tag_name} 运行`
        )
      }
    }
    throw new Error(
      '找不到最新 Release：仓库可能是私有的、GITHUB_TOKEN 无效或无权限，或没有已发布的 Release'
    )
  }
  const message = await readGithubError(response)
  throw new Error(`读取最新 Release 失败 ${response.status}${message ? `: ${message}` : ''}`)
}

const fetchLatestJson = async (release) => {
  const asset = (release.assets ?? []).find((item) => {
    return item.name === 'latest.json'
  })
  if (!asset) {
    throw new Error(`Release ${release.tag_name} 中缺少 latest.json 资源`)
  }
  log(`读取 ${release.tag_name}/latest.json`)
  const response = await fetchAssetResponse(asset)
  const data = await response.json()
  if (!data || typeof data !== 'object' || !data.version || !data.platforms) {
    throw new Error('latest.json 格式不正确')
  }
  return data
}

const parseFilename = (url) => {
  const raw = new URL(url).pathname.split('/').pop() ?? ''
  const filename = decodeURIComponent(raw)
  if (
    !filename ||
    filename === '.' ||
    filename === '..' ||
    filename.includes('/') ||
    filename.includes('\\')
  ) {
    throw new Error(`无法从 URL 解析文件名：${url}`)
  }
  return filename
}

const resolveAsset = (url, releaseAssets, releaseAssetById) => {
  const parts = new URL(url).pathname.split('/').filter(Boolean)
  const assetsIndex = parts.indexOf('assets')
  const assetId = assetsIndex >= 0 ? parts[assetsIndex + 1] : ''
  if (assetId && /^\d+$/.test(assetId)) {
    const asset = releaseAssetById.get(assetId)
    if (!asset?.name) {
      throw new Error(`找不到 Release 资源 ID：${assetId}`)
    }
    return { asset, filename: asset.name }
  }
  const filename = parseFilename(url)
  return { asset: releaseAssets.get(filename) ?? null, filename }
}

const main = async () => {
  const release = await fetchRelease()
  if (release.draft) {
    log(`注意：${release.tag_name} 是草稿 Release`)
  }
  const latest = await fetchLatestJson(release)
  const releaseAssets = new Map(
    (release.assets ?? []).map((asset) => {
      return [asset.name, asset]
    })
  )
  const releaseAssetById = new Map(
    (release.assets ?? []).map((asset) => {
      return [String(asset.id), asset]
    })
  )
  const assets = new Map()
  for (const [platformName, platform] of Object.entries(latest.platforms)) {
    if (!platform || typeof platform !== 'object' || typeof platform.url !== 'string') {
      throw new Error('latest.json 中存在无效的 platform 配置')
    }
    const resolved = resolveAsset(platform.url, releaseAssets, releaseAssetById)
    assets.set(platform.url, resolved)
    log(`${platformName} 对应资源：${resolved.filename}`)
  }
  if (assets.size === 0) {
    throw new Error('latest.json 中没有可同步的资源')
  }

  const extraAssets = (release.assets ?? []).filter((asset) => {
    if (asset.name === 'latest.json') {
      return false
    }
    return !Array.from(assets.values()).some((item) => {
      return item.filename === asset.name
    })
  })

  log(`同步版本 ${latest.version}，共 ${assets.size + extraAssets.length} 个文件`)
  const tempDir = await mkdtemp(join(tmpdir(), 'dianwo-sync2cf-'))
  try {
    for (const [url, item] of assets) {
      const destination = join(tempDir, item.filename)
      if (item.asset) {
        await downloadAsset(item.asset, destination)
      } else {
        await downloadUrl(url, destination)
      }
      const body = await readFile(destination)
      await putObject(
        objectKey(item.filename),
        body,
        'application/octet-stream',
        'public, max-age=31536000, immutable'
      )
    }

    for (const asset of extraAssets) {
      if (!asset?.name) {
        continue
      }
      const destination = join(tempDir, asset.name)
      await downloadAsset(asset, destination)
      const body = await readFile(destination)
      await putObject(
        objectKey(asset.name),
        body,
        'application/octet-stream',
        'public, max-age=31536000, immutable'
      )
    }

    for (const [platformName, platform] of Object.entries(latest.platforms)) {
      const originalUrl = platform.url
      const { filename } = assets.get(originalUrl)
      if (typeof platform.signature === 'string' && platform.signature) {
        await putObject(
          objectKey(`${filename}.sig`),
          Buffer.from(`${platform.signature}\n`),
          'application/octet-stream',
          'public, max-age=31536000, immutable'
        )
      }
      platform.url = `${publicBase}/${encodeURIComponent(filename)}`
      log(`更新 ${platformName} 下载地址 -> ${platform.url}`)
    }

    const latestAssets = (release.assets ?? [])
      .filter((asset) => {
        return typeof asset?.name === 'string' && asset.name !== 'latest.json'
      })
      .map((asset) => {
        return {
          name: asset.name,
          size: typeof asset.size === 'number' ? asset.size : 0,
          url: `${publicBase}/${encodeURIComponent(asset.name)}`,
        }
      })
    latest.assets = latestAssets

    const latestBody = Buffer.from(`${JSON.stringify(latest, null, 2)}\n`)
    await putObject(
      objectKey('latest.json'),
      latestBody,
      'application/json; charset=utf-8',
      'public, max-age=60'
    )
    log(`同步完成：${publicBase}/latest.json`)
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(`[sync2cf] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
