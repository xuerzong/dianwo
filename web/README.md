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

- `DATABASE_URL`：PostgreSQL 连接地址
- `AUTH_SECRET`：JWT 签名密钥（需与现有登录服务一致）
- `DEEPSEEK_API_KEY`：大模型接口密钥
- `CHUNKER_BASE_URL`：分词服务地址

登录认证接口暂未迁移，桌面端仍使用现有登录服务签发的 Token 通过 `Authorization: Bearer <token>` 访问接口。

## 内容

- `app/page.tsx`：首页布局，使用共享 UI 的下载按钮
- `app/page.module.less`：首页样式（无渐变背景）
- `app/layout.tsx`：站点标题、描述与图标
- `app/globals.css`：全局样式与共享颜色变量
- `app/api/v1`：桌面端同步、统计、大模型与分词接口
- `app/api/v1/community`：公共集合与公共内容查询接口，支持分页与搜索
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
