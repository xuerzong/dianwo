# Dianwo 官网与文档

使用 [Fumadocs](https://fumadocs.dev) 与 Next.js 构建的官网与文档站点，包含首页、下载页和文档内容。文档内容位于 `content/docs`。

## 开发

```bash
npm run docs:dev
```

默认监听 `http://localhost:9900`：

- `/`：官网首页
- `/download`：应用下载页
- `/docs/*`：文档

生产环境地址为 `https://dianwo.cc`。

## 构建与启动

```bash
npm run docs:build
npm run docs:preview
```

可选环境变量：

- `NEXT_PUBLIC_BASE_URL`：站点公开地址，默认使用 `https://dianwo.cc`
- `NEXT_PUBLIC_APP_URL`：应用站点地址，默认开发环境为 `http://localhost:9898`，生产环境为 `https://dash.dianwo.cc`
