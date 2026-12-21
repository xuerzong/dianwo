import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  transpilePackages: ['@dianwo.co/constants', '@dianwo.co/ui'],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  async rewrites() {
    return [
      {
        source: '/index.md',
        destination: '/llms.mdx/index.md',
      },
      {
        source: '/:path((?!llms\\.mdx/).+)\\.md',
        destination: '/llms.mdx/:path.md',
      },
      {
        source: '/:path((?!llms\\.txt$|llms-full\\.txt$|llms\\.mdx/).+)\\.txt',
        destination: '/llms.mdx/:path.txt',
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/docs',
        destination: '/',
        permanent: true,
      },
      {
        source: '/docs.md',
        destination: '/index.md',
        permanent: true,
      },
      {
        source: '/docs/:path*',
        destination: '/:path*',
        permanent: true,
      },
    ];
  },
};

export default withMDX(config);
