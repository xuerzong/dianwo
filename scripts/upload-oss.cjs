const fs = require('node:fs')
const path = require('node:path')
const OSS = require('ali-oss')

const [, , sourceDir, prefix, cacheMode] = process.argv

if (!sourceDir || !prefix) {
  throw new Error('Usage: node upload-oss.cjs <source-dir> <prefix> [immutable]')
}

const accessKeyId = process.env.ALI_OSS_ACCESS_KEY_ID
const accessKeySecret = process.env.ALI_OSS_ACCESS_KEY_SECRET
const bucket = process.env.ALI_OSS_BUCKET
const region = process.env.ALI_OSS_REGION

if (!accessKeyId || !accessKeySecret || !bucket || !region) {
  console.log('OSS credentials are not provided, skipping upload')
  process.exit(0)
}

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.onnx': 'application/octet-stream',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const client = new OSS({
  accessKeyId,
  accessKeySecret,
  bucket,
  region,
  secure: true,
  timeout: 120000,
})

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(file) : [file]
  })

const withRetry = async (task, attempts = 3) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      if (attempt >= attempts) {
        throw error
      }
      console.warn(`Upload failed (attempt ${attempt}/${attempts}), retrying...`, error.message)
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
    }
  }
}

const rootDir = path.resolve(sourceDir)
const files = walk(rootDir)

const uploadFile = async (file) => {
  const relativePath = path.relative(rootDir, file).split(path.sep).join('/')
  const key = `${prefix.replace(/^\/+|\/+$/g, '')}/${relativePath}`
  const cacheControl =
    cacheMode === 'immutable'
      ? 'public, max-age=31536000, immutable'
      : relativePath === 'latest.json'
        ? 'no-store, no-cache, must-revalidate'
        : 'public, max-age=3600, must-revalidate'

  await withRetry(() =>
    client.put(key, fs.readFileSync(file), {
      mime: mimeTypes[path.extname(file).toLowerCase()] || 'application/octet-stream',
      headers: {
        'Cache-Control': cacheControl,
      },
    })
  )

  console.log(`Uploaded ${key}`)
}

const run = async () => {
  const concurrency = 8
  let cursor = 0

  await Promise.all(
    Array.from({ length: Math.min(concurrency, files.length) }, async () => {
      while (cursor < files.length) {
        const file = files[cursor++]
        await uploadFile(file)
      }
    })
  )

  console.log(`Uploaded ${files.length} files to oss://${bucket}/${prefix}`)
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
