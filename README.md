<p align="center">
  <img width="100%" height="auto" src="./assets/hero.png"/>
</p>

<p align="center">
   一个由 AI 驱动的帮助你高效学习英语的 APP。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-000000?style=flat-square&logo=apple&logoColor=white" alt="macOS" />
  <img src="https://img.shields.io/badge/Windows-0078D6?style=flat-square&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI%2BPHBhdGggZmlsbD0iI2ZmZiIgZD0iTTAgMy40NDlMOS43NSAyLjF2OS40NTFIMG0xMC45NDktOS42MDJMMjQgMHYxMS40SDEwLjk0OU0wIDEyLjZoOS43NXY5LjQ1MUwwIDIwLjY5OU0xMC45NDkgMTIuNkgyNFYyNGwtMTIuOS0xLjgwMSIvPjwvc3ZnPg%3D%3D" alt="Windows" />
  <img src="https://img.shields.io/badge/Android-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/Chrome%20Extension-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Extension" />
  <img src="https://img.shields.io/badge/iOS-coming%20soon-000000?style=flat-square&logo=apple&logoColor=white" alt="iOS (coming soon)" />
</p>

## Demo

[https://github.com/user-attachments/assets/7609cfa9-b66b-49ba-b293-9c58936e477c](https://github.com/user-attachments/assets/6db370f0-ab5d-4677-a99a-538a1e873b0b)

## ✨ 功能特性

- 🧩 **语法拆块**：通过 Rust 原生运行的 spaCy 模型分析句子结构，把长句拆成主谓宾、从句和修饰成分等更容易理解的片段。
- 🤖 **AI 学习资料**：可接入大模型，为单词和短语生成音标、释义、词形变化、常用搭配和例句。
- 🔊 **本地发音**：使用 Kokoro ONNX 在本机为单词、片段和整句生成语音，逐段跟读。
- ⌨️ **逐段打字练习**：按照「片段 → 连读 → 整句」的顺序练习拼写，逐步建立句子语感。
- 🔁 **科学复习**：内置 FSRS 间隔复习，自动安排单词、句子和短语的复习时间。
- 📴 **本地优先**：语法和语音模型都保存在本机，学习数据默认不上传云端，无需账号即可使用，也可按需开启云端同步。
- 🌐 **后端可自部署**：云端同步、账号认证与 Web 官网后端均支持自行部署，提供 Docker Compose 配置，数据由自己掌控。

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

# Android（APK + AAB） beta
npm run release:android
```

分词（spaCy）和语音（Kokoro fp16）模型不会打进安装包，应用首次启动时会自动下载到本地模型目录，之后启动直接复用。下载完成后即可离线使用。

## 自部署云端同步

云端同步后端支持自部署，可选择以下方式：

| 方式   | 说明                                                                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Docker | 使用仓库中的 `docker/docker-compose.yml` 启动，环境变量与部署说明见 [web/README.md](./web/README.md)。                                                                                                             |
| Vercel | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fxuerzong%2Fdianwo&project-name=dianwo-web&repository-name=dianwo-web&root-directory=web) |
