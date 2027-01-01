import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'
import { withHashedCssModules, withLess } from '@dianwo.co/next-less'

const webRoot = path.dirname(fileURLToPath(import.meta.url))
const configuredCdnBaseUrl = process.env.NEXT_PUBLIC_CDN_BASE_URL?.trim()
const cdnBaseUrl = (() => {
  const candidate = configuredCdnBaseUrl
  if (!candidate || candidate === '/') {
    return ''
  }
  return candidate.replace(/\/+$/, '')
})()

const nextConfig: NextConfig = {
  output: 'standalone',
  assetPrefix: cdnBaseUrl || undefined,
  outputFileTracingRoot: path.join(webRoot, '..'),
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['pg', 'ali-oss'],
  agentRules: false,
  transpilePackages: [
    '@dianwo.co/constants',
    '@dianwo.co/ui',
    '@dianwo.co/upload',
    '@dianwo.co/utils',
  ],
  webpack: (config, { dev }) => {
    return withHashedCssModules(withLess(config), { dev })
  },
  async headers() {
    const corsHeaders = [
      { key: 'Access-Control-Allow-Origin', value: '*' },
      { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,PATCH,DELETE,OPTIONS' },
      {
        key: 'Access-Control-Allow-Headers',
        value: 'Content-Type, Authorization, Accept, x-api-key, x-user-id, x-access-token',
      },
      { key: 'Access-Control-Max-Age', value: '86400' },
    ]
    return [
      { source: '/api/:path*', headers: corsHeaders },
      { source: '/mcp', headers: corsHeaders },
    ]
  },
  experimental: {
    agentUpgrade: false,
  },
}

export default nextConfig
