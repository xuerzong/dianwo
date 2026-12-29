# AGENTS.md

本文件记录本仓库的代码规范，所有贡献者和 AI Agent 都应遵守。

## 项目结构

- `app/`：React + TypeScript 前端
- `desktop/`：Tauri 桌面壳 + Rust 本地后端（存储、模型下载、spaCy 分块、Kokoro TTS）
- `docs/`：基于 Fumadocs 的文档站点
- `packages/ui/`：应用与官网共享的 Base UI 组件和颜色令牌
- `web/`：基于 Next.js 的官网

## 前端代码规范

### 组件目录

所有组件必须使用独立目录，并遵循以下文件结构：

```text
components/
  Name/
    index.tsx
    index.module.less
```

- 组件入口文件固定为 `index.tsx`。
- 组件样式固定为同目录下的 `index.module.less`，使用 CSS Modules。
- 不要在 `components/Name.tsx` 或 `components/Name.module.less` 这种平铺结构中新增组件。
- 页面组件同样遵循该结构，例如 `pages/Home/index.tsx`、`pages/Home/index.module.less`。

### 图标尺寸

所有图标组件禁止使用 `size={number}`，统一在 `.module.less` 中设置 `width` 或 `height`：

```tsx
// 正确
<Search className={s.Icon} />

// 错误
<Search size={16} />
```

- 图标已有 `className` 时，在该类中设置尺寸。
- 图标没有 `className` 时，在父容器类中使用 `.Parent { svg { width: 1rem; height: 1rem; } }` 设置尺寸。

### font-weight

`font-weight` 只允许使用两个值：

```less
font-weight: normal;
font-weight: bold;
```

- 不要使用数字字重，如 `400`、`500`、`600`、`700`、`800`。
- 不要使用 `medium`、`semibold` 等关键字。
- 需要普通文本使用 `normal`，需要强调使用 `bold`。

### 尺寸单位

- `1px`、`2px` 等小于等于 `2px` 的细线尺寸使用 `px`。
- 其他尺寸统一使用 `rem`。
- `rem` 数值必须以 `0.125rem` 为步长，只允许出现 `0.125` 的整数倍，例如：

```less
0.125rem
0.25rem
0.375rem
0.5rem
0.625rem
0.75rem
1rem
1.125rem
1.25rem
```

- 不要出现 `0.3rem`、`0.7rem`、`1.1rem` 这类非 `0.125rem` 步长的值。
- 边框、分割线等极细尺寸使用 `1px` 或 `2px`。
- 以下场景保留 `px`，不受上面规则限制：
  - 媒体查询断点，例如 `@media (max-width: 640px)`
  - `z-index` 层级值
  - 根元素 `html` 的基准 `font-size: 16px`

### 函数

所有函数统一使用箭头函数：

```ts
const formatDate = (value: Date): string => {
  return value.toISOString()
}
```

- 不使用 `function` 声明。
- 组件、hooks、工具函数、事件回调、数组方法回调等均使用箭头函数。
- 调用函数时直接调用，不要使用 `void` 操作符包裹：

```tsx
// 正确
onClick={() => handleSave()}
useEffect(() => {
  load()
}, [load])

// 错误
onClick={() => void handleSave()}
useEffect(() => {
  void load()
}, [load])
```

- 所有 `if` / `else` 必须使用大括号，即使只有一行：

```ts
// 正确
if (value) {
  return value
} else {
  return fallback
}

// 错误
if (value) return value
else return fallback
```

- 不允许省略大括号的单行分支。

### React 组件类型

所有 React 组件必须显式声明为 `React.FC`：

```tsx
const Button: React.FC<ButtonProps> = ({ children }) => {
  return <button>{children}</button>
}
```

如果组件包含 `children`，使用 `React.PropsWithChildren`：

```tsx
interface CardProps {
  title: string
}

const Card: React.FC<React.PropsWithChildren<CardProps>> = ({ title, children }) => {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  )
}
```

- 不使用 `React.FunctionComponent`。
- 不省略组件类型标注。
- Props 使用 `interface` 定义，并与组件放在同一文件或就近的 `types` 文件中。

### 类型导入

只作为类型使用的导入必须使用 `import type`：

```ts
import type { Word } from '@/types'
```

### 数据请求

所有前后端请求统一使用 React Query（`@tanstack/react-query`）：

- 读取数据使用 `useQuery`，不要直接在组件或 `useEffect` 中调用 API 获取数据。
- 写入、更新、删除使用 `useMutation`。
- 查询使用稳定的 `queryKey` 数组，例如：

```ts
const wordsQuery = useQuery({
  queryKey: ['words', collectionId],
  queryFn: () => wordsApi.list({ collection_id: collectionId }),
})
```

- 变更成功后通过 `queryClient.invalidateQueries` 或 `queryClient.setQueryData` 更新相关数据。
- API 请求函数统一放在 `src/api/` 中，由 React Query hook 调用。
- 不要在业务组件里直接写 `fetch`；确需底层请求时也应由 query/mutation 包装。

### 其他约定

- 前端路径别名使用 `@/`。
- 样式类名使用 PascalCase，通过 `s.ClassName` 引用。
- 遵循现有目录、命名和 i18n 文案组织方式，不新增重复的组件或工具函数。
