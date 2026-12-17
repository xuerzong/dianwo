import stylelint from 'stylelint'

const { createPlugin, utils } = stylelint

const REM_STEP = 0.125
const PX_EPSILON = 0.001

const isInsideMedia = (node) => {
  let current = node.parent
  while (current) {
    if (current.type === 'atrule' && current.name.toLowerCase() === 'media') {
      return true
    }
    current = current.parent
  }
  return false
}

const isRootHtmlFontSize = (decl) => {
  if (decl.prop !== 'font-size' || !decl.parent || decl.parent.type !== 'rule') {
    return false
  }
  if (decl.value.replace(/\s*!important\s*$/i, '').trim() !== '16px') {
    return false
  }
  return decl.parent.selector
    .split(',')
    .map((selector) => selector.trim())
    .some((selector) => selector === 'html' || selector === ':root')
}

const isLessVariable = (decl) => {
  return decl.prop.startsWith('@')
}

const fontWeightKeywords = createPlugin('dianwo/font-weight-keywords', (primary) => {
  const ruleName = 'dianwo/font-weight-keywords'
  return (root, result) => {
    const validOptions = utils.validateOptions(result, ruleName, { actual: primary })
    if (!validOptions) {
      return
    }
    root.walkDecls('font-weight', (decl) => {
      const value = decl.value.replace(/\s*!important\s*$/i, '').trim()
      if (value !== 'normal' && value !== 'bold') {
        utils.report({
          result,
          ruleName,
          message: 'font-weight 只允许使用 normal 或 bold，请在 .module.less 中使用这两个关键字。',
          node: decl,
          word: decl.value,
        })
      }
    })
  }
})

const remStep = createPlugin('dianwo/rem-step', (primary) => {
  const ruleName = 'dianwo/rem-step'
  return (root, result) => {
    const validOptions = utils.validateOptions(result, ruleName, { actual: primary })
    if (!validOptions) {
      return
    }
    root.walkDecls((decl) => {
      const matches = [...decl.value.matchAll(/(?:-?\d*\.?\d+)rem\b/g)]
      for (const match of matches) {
        const raw = match[0].slice(0, -3)
        const value = Number.parseFloat(raw)
        const steps = value / REM_STEP
        if (Math.abs(steps - Math.round(steps)) > 0.000001) {
          utils.report({
            result,
            ruleName,
            message: `rem 数值必须是 0.125rem 的整数倍，${match[0]} 不符合规范。`,
            node: decl,
            word: match[0],
          })
        }
      }
    })
  }
})

const pxSize = createPlugin('dianwo/px-size', (primary) => {
  const ruleName = 'dianwo/px-size'
  return (root, result) => {
    const validOptions = utils.validateOptions(result, ruleName, { actual: primary })
    if (!validOptions) {
      return
    }
    root.walkDecls((decl) => {
      if (isLessVariable(decl) || isInsideMedia(decl) || decl.prop === 'z-index') {
        return
      }
      if (isRootHtmlFontSize(decl)) {
        return
      }
      const matches = [...decl.value.matchAll(/(?:-?\d*\.?\d+)px\b/g)]
      for (const match of matches) {
        const raw = match[0].slice(0, -2)
        const value = Math.abs(Number.parseFloat(raw))
        if (value > 2 + PX_EPSILON) {
          utils.report({
            result,
            ruleName,
            message: `除小于等于 2px 的细线、媒体查询断点、z-index 和 html 基准字号外，不要使用 px，${match[0]} 请改用 rem。`,
            node: decl,
            word: match[0],
          })
        }
      }
    })
  }
})

export default [fontWeightKeywords, remStep, pxSize]
