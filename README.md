<p align="center">
  <img width="100%" height="auto" src="./assets/hero.png" alt="Dianwo 英语" />
</p>

<h1 align="center">Dianwo 英语</h1>

<p align="center">
  <strong>本地优先的 AI 英语学习工具</strong><br />
  把句子拆成语法片段，逐段打字跟练，再用 FSRS 安排复习。<br />
  支持 macOS / Windows / Android / Chrome 扩展，模型可离线运行，也可选云端同步。
</p>

<p align="center">
  <a href="https://dianwo.cc/download">
    <img src="https://img.shields.io/badge/macOS-000000?style=flat-square&logo=apple&logoColor=white" alt="macOS" />
  </a>
  <a href="https://dianwo.cc/download">
    <img src="https://img.shields.io/badge/Windows-0078D6?style=flat-square&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI%2BPHBhdGggZmlsbD0iI2ZmZiIgZD0iTTAgMy40NDlMOS43NSAyLjF2OS40NTFIMG0xMC45NDktOS42MDJMMjQgMHYxMS40SDEwLjk0OU0wIDEyLjZoOS43NXY5LjQ1MUwwIDIwLjY5OU0xMC45NDkgMTIuNkgyNFYyNGwtMTIuOS0xLjgwMSIvPjwvc3ZnPg%3D%3D" alt="Windows" />
  </a>
  <a href="https://dianwo.cc/download">
    <img src="https://img.shields.io/badge/Android-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android" />
  </a>
  <a href="https://dianwo.cc/download">
    <img src="https://img.shields.io/badge/Chrome%20Extension-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Extension" />
  </a>
  <img src="https://img.shields.io/badge/iOS-coming%20soon-000000?style=flat-square&logo=apple&logoColor=white" alt="iOS (coming soon)" />
</p>

<p align="center">
  <a href="https://github.com/xuerzong/dianwo/releases/latest">
    <img src="https://img.shields.io/github/v/release/xuerzong/dianwo?style=flat-square" alt="Latest Release" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/github/license/xuerzong/dianwo?style=flat-square" alt="License" />
  </a>
  <a href="https://github.com/xuerzong/dianwo/stargazers">
    <img src="https://img.shields.io/github/stars/xuerzong/dianwo?style=flat-square" alt="GitHub Stars" />
  </a>
  <a href="https://dianwo.cc/docs">
    <img src="https://img.shields.io/badge/Docs-dianwo.cc-3d8bff?style=flat-square" alt="Documentation" />
  </a>
</p>

<p align="center">
  <a href="./README.en.md">English</a> ·
  <a href="https://dianwo.cc">官网</a> ·
  <a href="https://dianwo.cc/docs">文档</a> ·
  <a href="https://dianwo.cc/download">下载</a> ·
  <a href="https://github.com/xuerzong/dianwo/issues">问题反馈</a>
</p>

https://github.com/user-attachments/assets/6b6c1e63-8d2a-4835-8249-a2dd91779fa8

## 下载使用

| 平台                   | 下载                                         |
| ---------------------- | -------------------------------------------- |
| macOS（Apple Silicon） | [下载 DMG](https://dianwo.cc/download)       |
| Windows（x64）         | [下载安装包](https://dianwo.cc/download)     |
| Android（arm64）       | [下载 APK](https://dianwo.cc/download)       |
| Chrome / Edge          | [下载浏览器扩展](https://dianwo.cc/download) |
| iOS                    | 即将上线                                     |

也可以前往 [GitHub Releases](https://github.com/xuerzong/dianwo/releases) 查看历史版本和全部安装文件。

> 分词（spaCy）和语音（Kokoro）模型不会打进安装包，首次启动时按需下载到本地，下载完成后即可离线使用。

## 核心流程

1. **新建句子**：输入英文句子，自动拆成主谓宾、从句和修饰成分等语法片段。
2. **逐段跟练**：按照「片段 → 累积连读 → 整句」的顺序打字，逐步建立句子语感。
3. **间隔复习**：通过 FSRS 自动安排单词、短语和句子的复习时间。

## 功能特性

- 🧩 **语法拆块**：通过 Rust 原生运行的 spaCy 模型分析句子结构，把长句拆成更容易理解的片段。
- 🤖 **AI 学习资料**：可接入 OpenAI 兼容的大模型，为单词和短语生成音标、释义、词形变化、常用搭配和例句。
- 🔊 **本地发音**：使用 Kokoro ONNX 在本机为单词、片段和整句生成语音，逐段跟读。
- ⌨️ **逐段打字练习**：按照「片段 → 连读 → 整句」的顺序练习拼写，逐步建立句子语感。
- 🔁 **科学复习**：内置 FSRS 间隔复习，自动安排单词、句子和短语的复习时间。
- 🌐 **浏览器扩展**：在网页中划选英语单词或句子，一键添加到 Dianwo 集合。
- 🛠️ **MCP 接入**：支持桌面端本地 stdio MCP 和远程 HTTP MCP，让 AI 客户端直接查询和写入词库。
- 📴 **本地优先**：语法和语音模型都保存在本机，学习数据默认不上传云端，无需账号即可使用。
- ☁️ **可选云同步**：按需开启云端同步，多设备共享集合、内容和复习进度。
- 🐳 **后端可自部署**：云端同步、账号认证与 Web 后端均支持 Docker Compose 自部署，数据由自己掌控。

## 为什么选择 Dianwo

- **本地优先，不是云端套壳**：默认无需登录，不把学习数据上传到第三方服务器。
- **真正可离线使用**：分词和语音模型运行在本机，断网也能练习和复习。
- **不是单纯背单词**：围绕完整句子练习语法拆解、逐段输入和整句表达。
- **AI 是增强项，不是依赖项**：不配置大模型也能使用核心学习流程；配置后可自动生成学习资料。
- **数据属于你**：支持离线包导入导出，云端同步后端也可以自己部署。
- **开源可控**：桌面端、浏览器扩展、Web 和服务端代码都在同一个仓库中。

## 技术栈

- **桌面端**：Tauri 2 + React + TypeScript
- **本地后端**：Rust + SQLite
- **句子分析**：Rust 原生 spaCy 分词与依存分析
- **本地语音**：Kokoro ONNX + eSpeak 音素转换
- **复习算法**：FSRS
- **浏览器扩展**：Chrome Extension Manifest V3
- **云端服务**：Next.js + Docker Compose

```text
React + TypeScript (Tauri WebView)
        ↓ Tauri IPC
Rust Backend
  ├─ SQLite 本地存储
  ├─ 句子分析 (spaCy)
  ├─ 本地语音 (Kokoro)
  ├─ 模型下载与管理
  └─ 可选云同步 / MCP
```

## 环境要求

- Node.js 20+
- Rust（stable，含 `cargo`）
- macOS / Windows / Linux 的 Tauri 系统依赖

## 快速开始

```bash
npm install

npm run tauri dev
```

## 打包

```bash
# macOS / Windows 桌面端
npm run release

# Android（APK + AAB）
npm run release:android
```

## 自部署云端同步

云端同步后端支持自部署，可选择以下方式：

| 方式   | 说明                                                                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Docker | 使用仓库中的 `docker/docker-compose.yml` 启动，环境变量和部署说明见 [web/README.md](./web/README.md)。                                                                                                             |
| Vercel | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fxuerzong%2Fdianwo&project-name=dianwo-web&repository-name=dianwo-web&root-directory=web) |

## 参与贡献

欢迎提交 Issue 和 Pull Request：

- 反馈 Bug 或提出建议：[GitHub Issues](https://github.com/xuerzong/dianwo/issues)
- 参与代码贡献：请先阅读 [AGENTS.md](./AGENTS.md) 和项目文档
- 较大的功能改动建议先开 Issue 讨论方案

如果 Dianwo 对你有帮助，欢迎点个 Star ⭐，也欢迎分享给正在学英语的朋友。

## License

[AGPL-3.0](./LICENSE)
