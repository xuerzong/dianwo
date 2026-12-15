# Dianwo 官网

使用 [Next.js](https://nextjs.org/) 构建的静态官网，包含应用下载入口。

## 开发

```bash
npm run web:dev
```

## 构建

```bash
npm run web:build
```

构建产物输出到 `web/out`。

## 预览

```bash
npm run web:preview
```

## 内容

- `app/page.tsx`：首页布局，使用共享 UI 的下载按钮
- `app/page.module.less`：首页样式（无渐变背景）
- `app/layout.tsx`：站点标题、描述与图标
- `app/globals.css`：全局样式与共享颜色变量
- `next.config.ts`：静态导出与共享 UI 编译配置

## 共享 UI

应用与官网共用 `packages/ui`：

- `packages/ui/components`：Base UI 组件（Button、Input、Dialog 等）
- `packages/ui/components/colors.css`：颜色令牌

官网通过 `@dianwo/ui` 引用组件和颜色。

「下载应用」按钮指向
[GitHub Releases](https://github.com/xuerzong/dianwo-english/releases/latest)。
