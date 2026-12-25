interface WebpackLoaderConfig {
  loader?: string
  options?: Record<string, unknown>
}

interface WebpackRule {
  test?: RegExp | RegExp[]
  issuer?: RegExp | RegExp[]
  type?: string
  use?: WebpackLoaderConfig | WebpackLoaderConfig[] | string
  oneOf?: WebpackRule[]
  [key: string]: unknown
}

interface WebpackConfig {
  module: {
    rules: WebpackRule[]
  }
}

const hasNextCssRemoveMarker = (rule: WebpackRule): boolean => {
  return (
    rule.oneOf?.some((item) => {
      const marker = (item as Record<symbol, unknown>)[Symbol.for('__next_css_remove')]
      return marker === true
    }) ?? false
  )
}

const cloneRule = (rule: WebpackRule): WebpackRule => {
  return {
    ...rule,
    use: Array.isArray(rule.use)
      ? rule.use.map((item) => {
          return typeof item === 'object' && item !== null ? { ...item } : item
        })
      : rule.use,
  }
}

const addLessToRegExp = (rx: RegExp): RegExp => {
  return new RegExp(rx.source.replace('|sass', '|sass|less'), rx.flags)
}

const addLessToTest = (test: WebpackRule['test']): WebpackRule['test'] => {
  if (Array.isArray(test)) {
    return test.map((item) => {
      return item instanceof RegExp ? addLessToRegExp(item) : item
    })
  }
  if (test instanceof RegExp) {
    return addLessToRegExp(test)
  }
  return test
}

const usesIgnoreLoader = (rule: WebpackRule): boolean => {
  if (Array.isArray(rule.use)) {
    return (rule.use as unknown[]).includes('ignore-loader')
  }
  if (typeof rule.use === 'string') {
    return rule.use.includes('ignore-loader')
  }
  return false
}

export const withLess = (config: WebpackConfig): WebpackConfig => {
  const cssRule = config.module.rules.find(hasNextCssRemoveMarker)

  if (!cssRule) {
    throw new Error('Could not find Next.js CSS rule')
  }

  const preprocessorRules: WebpackRule[] = []

  cssRule.oneOf?.forEach((rule) => {
    const loader =
      typeof rule.use === 'object' && rule.use !== null && !Array.isArray(rule.use)
        ? rule.use.loader
        : undefined
    if (rule.test instanceof RegExp && rule.test.source.includes('(scss|sass)')) {
      preprocessorRules.push(rule)
    } else if (loader === 'error-loader') {
      rule.test = addLessToTest(rule.test)
    } else if (usesIgnoreLoader(rule)) {
      rule.test = addLessToTest(rule.test)
    } else if (rule.type === 'asset/resource') {
      rule.issuer = addLessToTest(rule.issuer)
    }
  })

  preprocessorRules.forEach((rule) => {
    const lessRule = cloneRule(rule)
    if (!(lessRule.test instanceof RegExp) || !Array.isArray(lessRule.use)) {
      return
    }
    lessRule.test = new RegExp(lessRule.test.source.replace('(scss|sass)', 'less'))
    lessRule.use.splice(-1, 1, {
      loader: 'less-loader',
      options: {
        sourceMap: true,
        lessOptions: {
          javascriptEnabled: true,
        },
      },
    })
    const index = cssRule.oneOf?.indexOf(rule) ?? -1
    if (index >= 0) {
      cssRule.oneOf?.splice(index + 1, 0, lessRule)
    }
  })

  return config
}

export default withLess
