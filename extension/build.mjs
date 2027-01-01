import react from '@vitejs/plugin-react'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, loadEnv } from 'vite'
import { DEFAULT_API_URL } from '../packages/constants/src/site.ts'

const root = dirname(fileURLToPath(import.meta.url))
const dist = resolve(root, 'dist')
const watch = process.argv.includes('--watch')
const fileEnv = loadEnv(
  process.env.NODE_ENV === 'development' ? 'development' : 'production',
  root,
  ''
)
const readEnv = (name) => process.env[name]?.trim() || fileEnv[name]?.trim() || ''
const defaultBaseUrl = (readEnv('VITE_REMOTE_API_BASE_URL') || DEFAULT_API_URL).replace(/\/+$/, '')
const extensionDefine = {
  __DIANWO_DEFAULT_BASE_URL__: JSON.stringify(defaultBaseUrl),
}

const inlineContentCssPlugin = () => ({
  name: 'dianwo-inline-content-css',
  enforce: 'post',
  generateBundle(_options, bundle) {
    const cssAssets = Object.entries(bundle).filter(
      ([fileName, output]) => output.type === 'asset' && fileName.endsWith('.css')
    )
    if (cssAssets.length === 0) {
      return
    }
    const css = cssAssets
      .map(([, output]) =>
        typeof output.source === 'string'
          ? output.source
          : Buffer.from(output.source).toString('utf8')
      )
      .join('\n')
    for (const output of Object.values(bundle)) {
      if (output.type === 'chunk' && output.isEntry) {
        output.code = `globalThis.__DIANWO_CONTENT_CSS__ = ${JSON.stringify(css)};\n${output.code}`
      }
    }
    for (const [fileName] of cssAssets) {
      delete bundle[fileName]
    }
  },
})

const popupConfig = {
  root,
  configFile: false,
  publicDir: false,
  base: './',
  plugins: [react()],
  define: extensionDefine,
  build: {
    outDir: dist,
    emptyOutDir: false,
    rollupOptions: {
      input: resolve(root, 'popup.html'),
    },
  },
}

const contentConfig = {
  root,
  configFile: false,
  publicDir: false,
  plugins: [react(), inlineContentCssPlugin()],
  define: {
    ...extensionDefine,
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: dist,
    emptyOutDir: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: resolve(root, 'src/content.tsx'),
      output: {
        format: 'iife',
        entryFileNames: 'content.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
}

const backgroundConfig = {
  root,
  configFile: false,
  publicDir: false,
  define: extensionDefine,
  build: {
    outDir: dist,
    emptyOutDir: false,
    rollupOptions: {
      input: resolve(root, 'src/background.ts'),
      output: {
        format: 'es',
        entryFileNames: 'background.js',
      },
    },
  },
}

const resolveExtensionVersion = () => {
  const raw = readEnv('EXTENSION_VERSION') || readEnv('RELEASE_TAG')
  if (!raw) {
    return null
  }
  const version = raw.replace(/^v/i, '')
  const parts = version.split('.')
  if (
    parts.length < 1 ||
    parts.length > 4 ||
    parts.some((part) => !/^\d+$/.test(part) || Number(part) > 65535)
  ) {
    throw new Error(`Invalid extension version: ${raw}`)
  }
  return parts.map((part) => String(Number(part))).join('.')
}

const copyStatic = async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'))
  const version = resolveExtensionVersion()
  if (version) {
    manifest.version = version
  }
  await writeFile(resolve(dist, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  await cp(resolve(root, 'icons'), resolve(dist, 'icons'), { recursive: true })
}

const main = async () => {
  await rm(dist, { recursive: true, force: true })
  await mkdir(dist, { recursive: true })
  await copyStatic()

  const configs = [popupConfig, contentConfig, backgroundConfig]

  if (watch) {
    const watchers = await Promise.all(
      configs.map((config) => build({ ...config, build: { ...config.build, watch: {} } }))
    )
    console.log(`watching extension sources -> ${dist}`)
    const close = () => {
      Promise.all(watchers.map((watcher) => watcher.close())).finally(() => process.exit(0))
    }
    process.on('SIGINT', close)
    process.on('SIGTERM', close)
    return
  }

  for (const config of configs) {
    await build(config)
  }
  console.log(`extension built -> ${dist}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
