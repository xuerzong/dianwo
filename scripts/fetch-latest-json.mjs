import { access, mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_LATEST_JSON_URL, DEFAULT_RELEASE_API_URL } from '../packages/constants/src/site.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = join(root, 'docs/public/latest.json')
const defaultSource = DEFAULT_LATEST_JSON_URL
const source = process.env.LATEST_JSON_URL?.trim() || defaultSource
const releaseApiUrl = DEFAULT_RELEASE_API_URL

const main = async () => {
  const isDev = process.argv.includes('--dev') || process.env.NODE_ENV === 'development'
  if (isDev) {
    try {
      await access(output)
      console.log('[latest-json] 开发环境已存在 docs/public/latest.json，跳过下载')
      return
    } catch {
      // 文件不存在时继续下载
    }
  }

  await rm(output, { force: true })
  const fetchJson = async (url, accept) => {
    const response = await fetch(url, {
      headers: {
        Accept: accept,
        'User-Agent': 'dianwo-web-build',
      },
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    return response.json()
  }
  try {
    let data
    try {
      data = await fetchJson(source, 'application/json')
    } catch (error) {
      if (source !== defaultSource) {
        throw error
      }
      const release = await fetchJson(releaseApiUrl, 'application/vnd.github+json')
      const asset = Array.isArray(release.assets)
        ? release.assets.find((item) => item?.name === 'latest.json')
        : null
      if (!asset?.url) {
        throw error
      }
      data = await fetchJson(asset.url, 'application/octet-stream')
    }
    if (
      !data ||
      typeof data !== 'object' ||
      typeof data.version !== 'string' ||
      !data.platforms ||
      typeof data.platforms !== 'object'
    ) {
      throw new Error('latest.json 格式不正确')
    }
    await mkdir(dirname(output), { recursive: true })
    await writeFile(output, `${JSON.stringify(data, null, 2)}\n`)
    console.log(
      `[latest-json] 已下载 ${source} -> docs/public/latest.json (v${data.version.replace(/^v/, '')})`
    )
  } catch (error) {
    console.warn(
      `[latest-json] 下载失败，将继续构建：${error instanceof Error ? error.message : String(error)}`
    )
  }
}

await main()
