<h1 align="center">Dianwo 英语</h1>

<p align="center">
   一款由 AI 驱动的英语学习软件
</p>


<p align="center">
  <img width="640" height="auto" alt="Demo" src="https://github.com/user-attachments/assets/3251f993-5d7e-42c5-b1ce-dbd49fa9726a" />
</p>

## Demo

[https://github.com/user-attachments/assets/7609cfa9-b66b-49ba-b293-9c58936e477c](https://github.com/user-attachments/assets/6db370f0-ab5d-4677-a99a-538a1e873b0b)

## ✨ 功能特性

- 🧩 **语法拆块**：通过 spaCy 分析句子结构，把长句拆成主谓宾、从句和修饰成分等更容易理解的片段。
- 🤖 **AI 学习资料**：可接入大模型，为单词和短语生成音标、释义、词形变化、常用搭配和例句。
- 🔊 **本地发音**：使用 Kokoro ONNX 在本机为单词、片段和整句生成语音，逐段跟读。
- ⌨️ **逐段打字练习**：按照「片段 → 连读 → 整句」的顺序练习拼写，逐步建立句子语感。
- 🔁 **科学复习**：内置 FSRS 间隔复习，自动安排单词、句子和短语的复习时间。
- 📴 **完全离线**：语法和语音模型都保存在本机，学习数据不上传云端，无需账号即可使用。

## 环境要求

- Node.js 20+
- Rust（stable，含 `cargo`）
- [uv](https://docs.astral.sh/uv/) + Python 3.10–3.13
- macOS / Windows / Linux 的 Tauri 系统依赖

## 快速开始

```bash
# 1. 安装前端依赖
npm install

# 2. 安装 Python 后端依赖
npm run backend:sync

# 3. 启动桌面应用（首次启动会自动下载 spaCy 分词模型和 Kokoro 语音模型）
npm run tauri dev
```

## 打包

```bash
npm run release
```

分词（spaCy）和语音（Kokoro fp16）模型不会打进安装包，应用首次启动时会自动下载到本地模型目录，之后启动直接复用。下载完成后即可离线使用。
