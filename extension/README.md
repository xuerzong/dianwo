# Dianwo Chrome 扩展

基于 React + Vite + TypeScript（Manifest V3）的 Chrome 扩展，在 Chrome 中选中英语单词或句子，一键添加到 Dianwo 的集合中。

## 构建

```bash
npm install
npm run extension:build
```

产物输出到 `extension/dist/`。开发时可以运行 `npm run extension:watch` 监听文件变化。

发布构建可通过 `EXTENSION_VERSION` 指定扩展版本，并通过 `VITE_REMOTE_API_BASE_URL` 指定默认服务器地址（未配置时使用 `https://api.dianwo.cc`），例如：

```bash
EXTENSION_VERSION=2026.12.31 VITE_REMOTE_API_BASE_URL=https://api.example.com npm run extension:build
```

也可以参考 `extension/.env.example` 在 `extension/.env` 中配置这些变量。

## 安装到 Chrome

1. 打开 `chrome://extensions`
2. 打开右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择 `extension/dist` 目录

## 配置

1. 在 Dianwo 桌面端「设置 → 账号 → Access Token」创建 Access Token
2. 复制用户 ID 和 Access Token
3. 点击浏览器工具栏中的扩展图标，填写服务器地址（默认 `https://api.dianwo.cc`，自部署可改为自己的地址）、用户 ID 和 Access Token
4. 点击「保存并连接」，成功后可以选择默认集合

## 使用

- 在任意网页选中英语单词或句子，点击浮动按钮「加入 Dianwo」，选择集合后点击「添加到集合」
- 也可以选中句子后右键，选择「添加所选句子到 Dianwo」
- 可额外填写中文翻译，留空则只保存句子

扩展通过 Dianwo MCP 接口（`/v1/mcp`）的 `x-user-id` 与 `x-access-token` 请求头鉴权，凭证只保存在本机 `chrome.storage.local` 中。
