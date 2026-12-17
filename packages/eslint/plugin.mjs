import path from 'node:path'

const getCalleeName = (callee) => {
  if (callee.type === 'Identifier') {
    return callee.name
  }
  if (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.type === 'Identifier'
  ) {
    return callee.property.name
  }
  return null
}

const isComponentInitializer = (node) => {
  if (!node) {
    return false
  }
  if (node.type === 'ArrowFunctionExpression') {
    return true
  }
  if (node.type === 'CallExpression') {
    const name = getCalleeName(node.callee)
    return name === 'memo' || name === 'forwardRef'
  }
  return false
}

const isForwardRefInitializer = (node) => {
  return node?.type === 'CallExpression' && getCalleeName(node.callee) === 'forwardRef'
}

const isUppercaseName = (name) => {
  return /^[A-Z]/.test(name)
}

const isMethodFunction = (node) => {
  const parent = node.parent
  if (!parent) {
    return false
  }
  if (parent.type === 'MethodDefinition') {
    return true
  }
  if (
    parent.type === 'Property' &&
    (parent.method || parent.kind === 'get' || parent.kind === 'set')
  ) {
    return true
  }
  return false
}

const dianwoPlugin = {
  rules: {
    'arrow-functions': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Require arrow functions instead of function declarations or expressions',
        },
        schema: [],
        messages: {
          noFunction: '所有函数统一使用箭头函数，禁止使用 function 声明或表达式。',
        },
      },
      create(context) {
        return {
          FunctionDeclaration(node) {
            context.report({ node, messageId: 'noFunction' })
          },
          FunctionExpression(node) {
            if (isMethodFunction(node)) {
              return
            }
            context.report({ node, messageId: 'noFunction' })
          },
        }
      },
    },
    'react-component-fc': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Require React components to be explicitly typed as React.FC',
        },
        schema: [],
        messages: {
          missingReactFc: 'React 组件 {{name}} 必须显式声明为 React.FC。',
        },
      },
      create(context) {
        const sourceCode = context.sourceCode
        return {
          VariableDeclarator(node) {
            if (node.id.type !== 'Identifier' || !isUppercaseName(node.id.name)) {
              return
            }
            if (!isComponentInitializer(node.init) || isForwardRefInitializer(node.init)) {
              return
            }
            const annotation = node.id.typeAnnotation?.typeAnnotation
            const annotationText = annotation ? sourceCode.getText(annotation) : ''
            if (!annotationText.startsWith('React.FC')) {
              context.report({
                node: node.id,
                messageId: 'missingReactFc',
                data: { name: node.id.name },
              })
            }
          },
        }
      },
    },
    'icon-no-size-number': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Disallow numeric size props on icons; use CSS rem dimensions instead',
        },
        schema: [],
        messages: {
          noSizeNumber: '不要给图标使用 size={number}，请在 .module.less 中设置 width/height。',
        },
      },
      create(context) {
        return {
          JSXAttribute(node) {
            if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'size') {
              return
            }
            if (!node.value || node.value.type !== 'JSXExpressionContainer') {
              return
            }
            const expression = node.value.expression
            if (expression.type === 'Literal' && typeof expression.value === 'number') {
              context.report({ node, messageId: 'noSizeNumber' })
            }
          },
        }
      },
    },
    'component-file-structure': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Disallow flat component files directly under components/pages/layouts directories',
        },
        schema: [],
        messages: {
          flatComponent:
            '不要把组件写成平铺文件 {{name}}，请使用独立目录 Name/index.tsx 与 index.module.less。',
        },
      },
      create(context) {
        return {
          Program(node) {
            const normalized = context.filename.split(path.sep).join('/')
            const match = normalized.match(
              /(?:^|\/)(?:app\/src\/(?:components|pages|layouts)|packages\/ui\/components|web\/components)\/([^/]+\.tsx)$/
            )
            if (!match) {
              return
            }
            context.report({
              node,
              messageId: 'flatComponent',
              data: { name: match[1] },
            })
          },
        }
      },
    },
  },
}

export default dianwoPlugin
