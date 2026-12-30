import globals from 'globals'
import tseslint from 'typescript-eslint'
import dianwo from './plugin.mjs'

const typeStyleRules = [
  'error',
  {
    selector: 'TSTypeReference[typeName.name="FunctionComponent"]',
    message: 'React 组件必须显式声明为 React.FC，不要使用 React.FunctionComponent。',
  },
  {
    selector: 'TSTypeReference[typeName.right.name="FunctionComponent"]',
    message: 'React 组件必须显式声明为 React.FC，不要使用 React.FunctionComponent。',
  },
]

const fetchRule = {
  selector: "CallExpression[callee.name='fetch']",
  message: '不要在页面或业务组件中直接使用 fetch，请通过 React Query 与 src/api/ 封装请求。',
}

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/out/**',
      '**/.next/**',
      'api/**',
      'desktop/**',
      'web/public/**',
      '**/*.d.ts',
    ],
  },
  {
    files: [
      'app/src/**/*.{ts,tsx}',
      'packages/ui/components/**/*.{ts,tsx}',
      'packages/ui/layouts/**/*.{ts,tsx}',
      'packages/ui/views/**/*.{ts,tsx}',
      'packages/upload/src/**/*.{ts,tsx}',
      'web/app/**/*.{ts,tsx}',
      'web/components/**/*.{ts,tsx}',
      'web/context/**/*.{ts,tsx}',
      'web/hooks/**/*.{ts,tsx}',
      'web/layouts/**/*.{ts,tsx}',
      'web/lib/**/*.{ts,tsx}',
      'web/services/**/*.{ts,tsx}',
    ],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2023,
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      dianwo,
    },
    rules: {
      curly: ['error', 'all'],
      'no-void': 'error',
      'prefer-arrow-callback': 'error',
      'no-restricted-syntax': typeStyleRules,
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports',
        },
      ],
      'dianwo/arrow-functions': 'error',
      'dianwo/ternary-depth': ['error', { max: 2 }],
      'dianwo/react-component-fc': 'error',
      'dianwo/icon-no-size-number': 'error',
      'dianwo/component-file-structure': 'error',
    },
  },
  {
    files: [
      'app/src/pages/**/*.{ts,tsx}',
      'app/src/components/**/*.{ts,tsx}',
      'web/app/**/*.{ts,tsx}',
      'web/components/**/*.{ts,tsx}',
      'web/layouts/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [...typeStyleRules, fetchRule],
    },
  },
  {
    files: ['app/src/components/MechanicalKeyboard/useKeyboardSound.ts'],
    rules: {
      'no-restricted-syntax': typeStyleRules,
    },
  }
)
