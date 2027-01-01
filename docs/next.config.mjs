import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMDX } from 'fumadocs-mdx/next'
import { withHashedCssModules, withLess } from '@dianwo.co/next-less'
import { DEFAULT_APP_URL } from '../packages/constants/src/site.ts'

const docsRoot = path.dirname(fileURLToPath(import.meta.url))
const appSrc = path.join(docsRoot, '../app/src')
const webRoot = path.join(docsRoot, '../web')
const runtimeRoot = path.join(docsRoot, 'guide-runtime')

const appUrl = (() => {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  return process.env.NODE_ENV === 'development' ? 'http://localhost:9898' : DEFAULT_APP_URL
})()

const withMDX = createMDX()

const resolveAtImport = (issuer, request) => {
  const subpath = request.slice(2)
  const normalizedIssuer = issuer.split(path.sep).join('/')
  if (normalizedIssuer.includes('/app/src/') || normalizedIssuer.endsWith('/app/src')) {
    return path.join(appSrc, subpath)
  }
  if (normalizedIssuer.includes('/web/')) {
    return path.join(webRoot, subpath)
  }
  return path.join(docsRoot, subpath)
}

const withGuideRuntime = (config) => {
  config.resolve.alias = {
    ...config.resolve.alias,
    '@tauri-apps/api/core': path.join(runtimeRoot, 'tauri/core.ts'),
    '@tauri-apps/api/event': path.join(runtimeRoot, 'tauri/event.ts'),
    '@tauri-apps/api/window': path.join(runtimeRoot, 'tauri/window.ts'),
    '@tauri-apps/api/app': path.join(runtimeRoot, 'tauri/app.ts'),
    '@tauri-apps/plugin-opener': path.join(runtimeRoot, 'tauri/opener.ts'),
    '@tauri-apps/plugin-dialog': path.join(runtimeRoot, 'tauri/dialog.ts'),
    '@tauri-apps/plugin-deep-link': path.join(runtimeRoot, 'tauri/deep-link.ts'),
    '@tauri-apps/plugin-updater': path.join(runtimeRoot, 'tauri/updater.ts'),
    '@tauri-apps/plugin-process': path.join(runtimeRoot, 'tauri/process.ts'),
  }
  config.resolve.modules = [
    ...(config.resolve.modules ?? ['node_modules']),
    path.join(docsRoot, '../node_modules'),
    path.join(docsRoot, '../app/node_modules'),
    path.join(docsRoot, '../web/node_modules'),
  ]
  config.plugins.push({
    apply(compiler) {
      compiler.hooks.normalModuleFactory.tap('GuideAtAlias', (factory) => {
        factory.hooks.beforeResolve.tap('GuideAtAlias', (data) => {
          if (!data?.request?.startsWith('@/')) {
            return
          }
          const issuer = data.contextInfo?.issuer ?? data.context ?? ''
          data.request = resolveAtImport(issuer, data.request)
        })
      })
    },
  })
  return config
}

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  transpilePackages: ['@dianwo.co/constants', '@dianwo.co/ui', '@dianwo.co/utils'],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    externalDir: true,
  },
  webpack: (config, { dev, webpack }) => {
    const nextConfig = withGuideRuntime(withHashedCssModules(withLess(config), { dev }))
    nextConfig.plugins.push(
      new webpack.DefinePlugin({
        'import.meta.env': JSON.stringify({
          DEV: process.env.NODE_ENV !== 'production',
          PROD: process.env.NODE_ENV === 'production',
          MODE: process.env.NODE_ENV ?? 'development',
          SSR: false,
          VITE_REMOTE_API_BASE_URL: '',
          VITE_WEB_BASE_URL: '',
        }),
      })
    )
    nextConfig.module.rules.unshift(
      {
        test: /app[\\/]src[\\/]styles[\\/]global\.less$/,
        enforce: 'pre',
        use: [path.join(runtimeRoot, 'prefix-global-loader.cjs')],
      },
      {
        test: /web[\\/]app[\\/]globals\.css$/,
        enforce: 'pre',
        use: [path.join(runtimeRoot, 'prefix-global-loader.cjs')],
      },
      {
        test: /(?:packages[\\/]ui[\\/]components[\\/]colors\.css|dianwo\.co[\\/]ui[\\/]colors\.css)$/,
        resourceQuery: /guide-preview/,
        enforce: 'pre',
        use: [path.join(runtimeRoot, 'prefix-global-loader.cjs')],
      },
      {
        test: /(?:app[\\/]src|packages[\\/]ui|web)[\\/].*\.less$/,
        enforce: 'pre',
        use: [path.join(runtimeRoot, 'preview-media-loader.cjs')],
      }
    )
    return nextConfig
  },
  async rewrites() {
    return [
      {
        source: '/fonts/:path*',
        destination: '/guide-assets/fonts/:path*',
      },
      {
        source: '/audios/:path*',
        destination: '/guide-assets/audios/:path*',
      },
      {
        source: '/imgs/:path*',
        destination: '/guide-assets/imgs/:path*',
      },
      {
        source: '/:path((?!llms\\.mdx/).+)\\.md',
        destination: '/llms.mdx/:path.md',
      },
      {
        source: '/:path((?!llms\\.txt$|llms-full\\.txt$|llms\\.mdx/).+)\\.txt',
        destination: '/llms.mdx/:path.txt',
      },
    ]
  },
  async redirects() {
    return [
      {
        source: '/index.md',
        destination: '/docs.md',
        permanent: true,
      },
      {
        source: '/docs/api',
        destination: '/docs/developer/api',
        permanent: true,
      },
      {
        source: '/docs/api/:path*',
        destination: '/docs/developer/api/:path*',
        permanent: true,
      },
      {
        source: '/docs/mcp',
        destination: '/docs/developer/mcp',
        permanent: true,
      },
      {
        source: '/docs/mcp/:path*',
        destination: '/docs/developer/mcp/:path*',
        permanent: true,
      },
      {
        source: '/resources',
        destination: `${appUrl}/resources`,
        permanent: false,
      },
      {
        source: '/resources/:path*',
        destination: `${appUrl}/resources/:path*`,
        permanent: false,
      },
      {
        source: '/users/:path*',
        destination: `${appUrl}/users/:path*`,
        permanent: false,
      },
      {
        source: '/share/:path*',
        destination: `${appUrl}/share/:path*`,
        permanent: false,
      },
      {
        source: '/login',
        destination: `${appUrl}/login`,
        permanent: false,
      },
    ]
  },
}

export default withMDX(config)
