# Dianwo 官网

使用 [Next.js](https://nextjs.org/) 构建的官网与服务端 API，包含应用下载入口和桌面端同步接口。

## 开发

```bash
npm run web:dev
```

默认监听 `http://localhost:9898`。

## 构建与启动

```bash
npm run web:build
npm run web:start
```

也可以使用 `npm run web:preview` 启动构建后的服务。

## 桌面端 API

桌面端同步接口位于 `app/api/v1`，由 Next.js 服务端路由提供，需要配置以下环境变量：

- `DATABASE_URL`：PostgreSQL 连接地址（桌面端业务数据；`users.union_id` 保存 `english-h5` 用户 ID）
- `ENGLISH_H5_API_BASE_URL`：`english-h5` 认证与用户服务地址（本地为 `http://localhost:9899`）
- `DEEPSEEK_API_KEY`：大模型接口密钥
- `CHUNKER_BASE_URL`：分词服务地址

登录认证统一由 `english-h5` 的 `/api/v1/auth/*` 接口提供，本服务通过 `/api/v1/auth/*` 代理转发；本地数据库只通过 `users.union_id` 关联 `english-h5` 的用户 ID。

## 内容

- `app/page.tsx`：首页布局，使用共享 UI 的下载按钮
- `app/page.module.less`：首页样式（无渐变背景）
- `app/layout.tsx`：站点标题、描述与图标
- `app/globals.css`：全局样式与共享颜色变量
- `app/api/v1`：桌面端同步、统计、大模型与分词接口
- `app/(site)/resources`：资源集合与内容页面，服务端直接查询数据库，分页使用 `pageNo` / `pageSize`
- `app/api/v1/mcp`、`app/mcp`：MCP 服务接口
- `lib/server`：数据库表结构、查询、变更与服务端逻辑
- `next.config.ts`：SSR 与共享 UI 编译配置

## 共享 UI

应用与官网共用 `packages/ui`：

- `packages/ui/components`：Base UI 组件（Button、Input、Dialog 等）
- `packages/ui/components/colors.css`：颜色令牌

官网通过 `@dianwo/ui` 引用组件和颜色。

「下载应用」按钮指向
[GitHub Releases](https://github.com/xuerzong/dianwo-english/releases/latest)。
