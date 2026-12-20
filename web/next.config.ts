import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const webRoot = path.dirname(fileURLToPath(import.meta.url))

const cloneRule = (rule: any): any => {
  return {
    ...rule,
    use: Array.isArray(rule.use)
      ? rule.use.map((item: any) => {
          return typeof item === 'object' && item !== null ? { ...item } : item
        })
      : rule.use,
  }
}

const addLessToRegExp = (rx: RegExp): RegExp => {
  return new RegExp(rx.source.replace('|sass', '|sass|less'), rx.flags)
}

const addLessToTest = (test: any): any => {
  if (Array.isArray(test)) {
    return test.map((item: any) => {
      return item instanceof RegExp ? addLessToRegExp(item) : item
    })
  } else if (test instanceof RegExp) {
    return addLessToRegExp(test)
  } else {
    return test
  }
}

const usesIgnoreLoader = (rule: any): boolean => {
  if (Array.isArray(rule.use)) {
    return rule.use.includes('ignore-loader')
  } else if (typeof rule.use === 'string') {
    return rule.use.includes('ignore-loader')
  } else {
    return false
  }
}

const withLess = (config: any): any => {
  const cssRule = config.module.rules.find((rule: any) => {
    return rule.oneOf?.some((item: any) => {
      return item[Symbol.for('__next_css_remove')] === true
    })
  })

  if (!cssRule) {
    throw new Error('Could not find Next.js CSS rule')
  }

  const preprocessorRules: any[] = []

  cssRule.oneOf.forEach((rule: any) => {
    if (rule.test instanceof RegExp && rule.test.source.includes('(scss|sass)')) {
      preprocessorRules.push(rule)
    } else if (rule.use?.loader === 'error-loader') {
      rule.test = addLessToTest(rule.test)
    } else if (usesIgnoreLoader(rule)) {
      rule.test = addLessToTest(rule.test)
    } else if (rule.type === 'asset/resource') {
      rule.issuer = addLessToTest(rule.issuer)
    }
  })

  preprocessorRules.forEach((rule: any) => {
    const lessRule = cloneRule(rule)
    lessRule.test = new RegExp(rule.test.source.replace('(scss|sass)', 'less'))
    lessRule.use.splice(-1, 1, {
      loader: 'less-loader',
      options: {
        sourceMap: true,
        lessOptions: {
          javascriptEnabled: true,
        },
      },
    })
    cssRule.oneOf.splice(cssRule.oneOf.indexOf(rule) + 1, 0, lessRule)
  })

  return config
}

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(webRoot, '..'),
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['pg'],
  agentRules: false,
  transpilePackages: ['@dianwo.co/constants', '@dianwo.co/ui'],
  webpack: (config) => {
    return withLess(config)
  },
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,PATCH,DELETE,OPTIONS' },
          {
            key: 'Access-Control-Allow-Headers',
            value: 'Content-Type, Authorization, Accept, x-api-key, x-user-id, x-access-token',
          },
          { key: 'Access-Control-Max-Age', value: '86400' },
        ],
      },
      {
        source: '/mcp',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,PATCH,DELETE,OPTIONS' },
          {
            key: 'Access-Control-Allow-Headers',
            value: 'Content-Type, Authorization, Accept, x-api-key, x-user-id, x-access-token',
          },
          { key: 'Access-Control-Max-Age', value: '86400' },
        ],
      },
    ]
  },
  experimental: {
    agentUpgrade: false,
  },
}

export default nextConfig
