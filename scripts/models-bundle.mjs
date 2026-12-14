import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const api = join(root, 'api')
const target = resolve(root, 'desktop/resources/kokoro')
const model = 'kokoro-v1.0.fp16.onnx'
const voices = 'voices-v1.0.bin'
const files = [model, voices]

if (files.every((name) => existsSync(join(target, name)))) {
  console.log('[models] Kokoro fp16 已就绪')
  process.exit(0)
}

// Reuse a copy the app already downloaded instead of pulling 180 MB again.
const cacheRoots = [
  join(homedir(), 'Library/Application Support/me.xuco.dianwo/models/kokoro'),
  join(homedir(), '.local/share/me.xuco.dianwo/models/kokoro'),
  join(process.env.APPDATA ?? join(homedir(), 'AppData/Roaming'), 'me.xuco.dianwo/models/kokoro'),
  join(api, 'models/kokoro'),
]
const cache = cacheRoots.find((dir) => files.every((name) => existsSync(join(dir, name))))

mkdirSync(target, { recursive: true })

if (cache) {
  console.log(`[models] 复用已下载的模型：${cache}`)
  for (const name of files) {
    copyFileSync(join(cache, name), join(target, name))
  }
} else {
  console.log('[models] 下载 Kokoro fp16 模型到 desktop/resources/kokoro …')
  const result = spawnSync('uv', ['run', 'dianwo-download', 'kokoro', '--precision', 'fp16'], {
    cwd: api,
    stdio: 'inherit',
    env: { ...process.env, DIANWO_KOKORO_DIR: target },
  })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

const missing = files.filter((name) => !existsSync(join(target, name)))
if (missing.length > 0) {
  console.error(`[models] 缺少模型文件：${missing.join(', ')}`)
  process.exit(1)
}

const size = files.reduce((total, name) => total + statSync(join(target, name)).size, 0)
console.log(`[models] 已准备好 ${(size / 1e6).toFixed(0)} MB 到 desktop/resources/kokoro`)
