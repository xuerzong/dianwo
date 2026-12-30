import { access, mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = join(root, 'web/public/latest.json')
const source =
  process.env.LATEST_JSON_URL?.trim() ||
  'https://github.com/xuerzong/dianwo/releases/latest/download/latest.json'

const main = async () => {
  const isDev = process.argv.includes('--dev') || process.env.NODE_ENV === 'development'
  if (isDev) {
    try {
      await access(output)
      console.log('[latest-json] 开发环境已存在 web/public/latest.json，跳过下载')
      return
    } catch {
      // 文件不存在时继续下载
    }
  }

  await rm(output, { force: true })
  try {
    const response = await fetch(source, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'dianwo-web-build',
      },
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    const data = await response.json()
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
      `[latest-json] 已下载 ${source} -> web/public/latest.json (v${data.version.replace(/^v/, '')})`
    )
  } catch (error) {
    console.warn(
      `[latest-json] 下载失败，将继续构建：${error instanceof Error ? error.message : String(error)}`
    )
  }
}

await main()
