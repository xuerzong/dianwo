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

使用 `web/Dockerfile` 以 Next.js standalone 模式构建并启动官网镜像。构建上下文需要是仓库根目录，因为官网依赖 workspace 包：

```bash
docker build -f web/Dockerfile -t dianwo-web .
docker run --rm -p 9898:9898 --env-file web/.env dianwo-web
```

使用 `web/Dockerfile.cdn` 构建静态资源走 CDN 的镜像（需配置 `NEXT_PUBLIC_CDN_BASE_URL`，如 `https://cdn.dianwo.co/web-next`；未配置时默认走 `/`，但该镜像不包含静态资源）。构建时会将 `.next/static` 和 `public` 上传到 OSS，镜像内不再包含静态资源：

```bash
docker build -f web/Dockerfile.cdn -t dianwo-web .
docker run --rm -p 9898:9898 --env-file web/.env dianwo-web
```

上传 OSS 需要传入构建参数 `ALI_OSS_ACCESS_KEY_ID`、`ALI_OSS_ACCESS_KEY_SECRET`、`ALI_OSS_BUCKET`、`ALI_OSS_REGION`；未提供时会跳过上传。`NEXT_PUBLIC_CDN_BASE_URL` 未配置时默认走 `/`（本地静态资源），需要 CDN 时再设为 CDN 地址。

## E2E 测试

先确保本地 PostgreSQL 可用，并已配置 `web/.env`。首次运行需要安装浏览器：

```bash
npx playwright install chromium
npm run web:test:e2e
```

测试会复用已经启动的 `http://localhost:9898`；如果服务未启动，会自动拉起开发服务器。用例覆盖登录、创建集合、生成分享链接，以及另一名用户通过分享页加入集合。

## 桌面端 API

桌面端同步接口位于 `app/api/v1`，由 Next.js 服务端路由提供，需要配置以下环境变量：

- `DATABASE_URL`：PostgreSQL 连接地址（桌面端业务与用户认证数据）
- `REDIS_URL`：Redis 连接地址（认证接口限流；未配置时跳过限流）
- `BETTER_AUTH_URL`：Better Auth 服务地址（本地为 `http://localhost:9898`）
- `BETTER_AUTH_SECRET`：Better Auth 加密密钥
- `BETTER_AUTH_TRUSTED_ORIGINS`：可选，逗号分隔的额外可信来源
- `BETTER_AUTH_COOKIE_DOMAIN`：可选，跨子域 Cookie 的 Domain；未配置时根据 `BASE_URL` 自动推导（本地开发不启用）
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`：GitHub OAuth 登录配置
- `SSO_API_BASE_URL`：第三方服务地址，手机验证码和邮件发送共用；启用时需要同时配置 `SUPER_TOKEN`，手机验证码请求使用 `SSO_API_TOKEN`（未配置时回退使用 `SUPER_TOKEN`），邮件发送使用 `SUPER_TOKEN`
- `SSO_API_TOKEN`：SSO 接口访问令牌，作为 `x-api-token` 请求头携带
- `SUPER_TOKEN`：Super Token，用于邮件发送的 `x-super-token` 请求头、MCP 公共内容创建和 `/api/v1/cron`
- `CHUNKER_BASE_URL`：分词服务地址
- `UPLOAD_PROVIDER`：可选，上传服务提供方，支持 `oss`、`s3`、`r2`；不指定时自动根据配置检测
- `UPLOAD_PUBLIC_BASE_URL`：上传对象的公开访问基础地址，用于生成 CDN 下载 URL
- `DPKG_CDN_PREFIX`：公共集合 `.dpkg` 在对象存储中的路径前缀，默认 `dianwo-english/collections`
- `ALI_OSS_ACCESS_KEY_ID` / `ALI_OSS_ACCESS_KEY_SECRET` / `ALI_OSS_BUCKET` / `ALI_OSS_REGION`：阿里云 OSS 上传配置
- `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` / `CLOUDFLARE_ACCOUNT_ID`（或 `R2_ENDPOINT`）：Cloudflare R2 上传配置；也支持 `S3_*` 通用变量名

用户认证由本服务使用 Better Auth 提供，支持 GitHub 登录、邮箱/手机号验证码登录、账号密码登录；仅手机验证码发送与校验调用第三方服务接口。

## 内容

- `app/(dianwo)/(site)/page.tsx`：首页布局，使用共享 UI 的下载按钮
- `app/(dianwo)/(site)/page.module.less`：首页样式（无渐变背景）
- `app/(dianwo)/(site)/download`：下载页
- `app/(dianwo)/login`：登录页
- `app/(dianwo.dash)/dash`：资源、用户和分享等应用页面
- `app/layout.tsx`：站点标题、描述与图标
- `app/globals.css`：全局样式与共享颜色变量
- `app/api/v1`：桌面端同步、统计、分词与 MCP 接口
- `proxy.ts`、`lib/middleware/proxy.ts`：将 `BASE_URL/dash/*` 重定向到 `DASH_BASE_URL/*`，并在应用站点把公开路径改写到 `/dash`；`API_BASE_URL/*` 指向 `/api/*`，`BASE_URL/api/*` 仍可直接访问
- `app/api/v1/mcp`、`app/mcp`：MCP 服务接口
- `lib`：数据库表结构、查询、变更与服务端逻辑
- `next.config.ts`：SSR 与共享 UI 编译配置

## 共享 UI

应用与官网共用 `packages/ui`：

- `packages/ui/components`：Base UI 组件（Button、Input、Dialog 等）
- `packages/ui/components/colors.css`：颜色令牌

官网通过 `@dianwo.co/ui` 引用组件和颜色。

「下载应用」按钮指向
[GitHub Releases](https://github.com/xuerzong/dianwo-english/releases/latest)。
