import react from '@vitejs/plugin-react'
import { cp, mkdir, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = dirname(fileURLToPath(import.meta.url))
const dist = resolve(root, 'dist')
const watch = process.argv.includes('--watch')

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

const copyStatic = async () => {
  await cp(resolve(root, 'manifest.json'), resolve(dist, 'manifest.json'))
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
