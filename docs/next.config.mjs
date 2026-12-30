import { createMDX } from 'fumadocs-mdx/next'
import { withHashedCssModules, withLess } from '@dianwo.co/next-less'

const appUrl = (() => {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  return process.env.NODE_ENV === 'development' ? 'http://localhost:9898' : 'https://dash.dianwo.cc'
})()

const withMDX = createMDX()

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  transpilePackages: ['@dianwo.co/constants', '@dianwo.co/ui'],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  webpack: (config, { dev }) => {
    return withHashedCssModules(withLess(config), { dev })
  },
  async rewrites() {
    return [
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
