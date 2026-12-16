import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = join(root, 'web/public/latest.json')
const source =
  process.env.LATEST_JSON_URL?.trim() ||
  'https://cdn.xuerzong.com/dianwo-english/latest.json'

const main = async () => {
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
    console.log(`[latest-json] 已下载 ${source} -> web/public/latest.json (v${data.version.replace(/^v/, '')})`)
  } catch (error) {
    console.warn(
      `[latest-json] 下载失败，将继续构建：${error instanceof Error ? error.message : String(error)}`
    )
  }
}

await main()
