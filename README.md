# Dianwo 英语 · 句子拆块练习（桌面版）

一个完全本地运行的英语句子练习桌面应用。

输入一句英文，应用会用 **spaCy**（`en_core_web_sm`）按语法成分把它拆成若干「片段」，再用 **Kokoro ONNX** 为每个片段生成
本地发音，最后按照「片段 → 逐段连起来 → 整句」的顺序带你打字练习。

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

# 3. 下载模型（也可以启动后在右下角「设置 → 模型」里点按钮）
npm run models:spacy
npm run models:kokoro          # int8，约 114 MB + 27 MB voices

# 4. 启动桌面应用
npm run tauri dev
```

## 打包

```bash
npm run release
```
