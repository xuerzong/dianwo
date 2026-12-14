# Dianwo 官网

使用 [Rspress](https://rspress.rs/zh/) 构建的静态官网，包含应用下载入口。

## 开发

```bash
npm run web:dev
```

## 构建

```bash
npm run web:build
```

构建产物输出到 `web/doc_build`。

## 预览

```bash
npm run web:preview
```

## 内容

- `docs/index.mdx`：自定义首页布局，使用共享 UI 的下载按钮
- `docs/index.module.less`：首页样式（无渐变背景）
- `rspress.config.ts`：站点标题、导航、社交链接、构建配置
- `styles/index.css`：Rspress 主题变量映射

## 共享 UI

应用与官网共用 `packages/ui`：

- `packages/ui/components`：Base UI 组件（Button、Input、Dialog 等）
- `packages/ui/components/colors.css`：颜色令牌

官网通过 `@dianwo/ui` 引用组件和颜色。

「下载应用」按钮指向
[GitHub Releases](https://github.com/xuerzong/dianwo-desktop/releases/latest)。
