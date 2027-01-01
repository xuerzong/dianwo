const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const OSS = require('ali-oss')

const args = process.argv.slice(2)
const sourceDir = args[0]
const prefix = args[1]
const cacheMode = args.includes('immutable') ? 'immutable' : undefined
const shouldPrune = args.includes('prune')

if (!sourceDir || !prefix) {
  throw new Error('Usage: node upload-oss.cjs <source-dir> <prefix> [immutable] [prune]')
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
const normalizedPrefix = prefix.replace(/^\/+|\/+$/g, '')
const objectPrefix = `${normalizedPrefix}/`
const normalizeEtag = (value) =>
  String(value ?? '')
    .replace(/"/g, '')
    .toLowerCase()
const md5File = (file) => {
  const content = fs.readFileSync(file)
  return {
    content,
    md5: crypto.createHash('md5').update(content).digest('hex'),
  }
}

const listExistingObjects = async () => {
  const existing = new Map()
  let marker
  do {
    const result = await withRetry(() =>
      client.list({
        prefix: objectPrefix,
        'max-keys': 1000,
        marker,
      })
    )
    for (const object of result.objects ?? []) {
      existing.set(object.name, normalizeEtag(object.etag))
    }
    marker = result.isTruncated ? result.nextMarker : undefined
  } while (marker)
  return existing
}

const deleteObject = async (key) => {
  await withRetry(() => client.delete(key))
  console.log(`Deleted ${key}`)
}

const run = async () => {
  let existing = new Map()
  try {
    existing = await listExistingObjects()
  } catch (error) {
    console.warn(
      `Failed to list existing OSS objects, uploading all files: ${error instanceof Error ? error.message : String(error)}`
    )
  }

  const localKeys = new Set()
  let uploaded = 0
  let skipped = 0
  const concurrency = 8
  let cursor = 0

  await Promise.all(
    Array.from({ length: Math.min(concurrency, files.length) }, async () => {
      while (cursor < files.length) {
        const file = files[cursor++]
        const relativePath = path.relative(rootDir, file).split(path.sep).join('/')
        const key = `${normalizedPrefix}/${relativePath}`
        localKeys.add(key)
        const { content, md5 } = md5File(file)
        if (existing.get(key) === md5) {
          skipped += 1
          continue
        }
        const cacheControl =
          cacheMode === 'immutable'
            ? 'public, max-age=31536000, immutable'
            : relativePath === 'latest.json'
              ? 'no-store, no-cache, must-revalidate'
              : 'public, max-age=3600, must-revalidate'

        await withRetry(() =>
          client.put(key, content, {
            mime: mimeTypes[path.extname(file).toLowerCase()] || 'application/octet-stream',
            headers: {
              'Cache-Control': cacheControl,
            },
          })
        )
        uploaded += 1
        console.log(`Uploaded ${key}`)
      }
    })
  )

  if (shouldPrune) {
    const staleKeys = [...existing.keys()].filter((key) => !localKeys.has(key))
    let staleCursor = 0
    let deleted = 0
    await Promise.all(
      Array.from({ length: Math.min(concurrency, staleKeys.length) }, async () => {
        while (staleCursor < staleKeys.length) {
          const key = staleKeys[staleCursor++]
          await deleteObject(key)
          deleted += 1
        }
      })
    )
    console.log(`Deleted ${deleted} stale files from oss://${bucket}/${normalizedPrefix}`)
  }

  console.log(
    `Synced ${files.length} files to oss://${bucket}/${normalizedPrefix} (uploaded ${uploaded}, skipped ${skipped})`
  )
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
