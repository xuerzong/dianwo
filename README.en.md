<p align="center">
  <img width="100%" height="auto" src="./assets/hero.png" alt="Dianwo English" />
</p>

<h1 align="center">Dianwo English</h1>

<p align="center">
  <strong>A local-first AI English learning app</strong><br />
  Break sentences into meaningful chunks, practice typing chunk by chunk, and review with FSRS.<br />
  Available on macOS, Windows, Android, and Chrome, with offline models and optional cloud sync.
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

https://github.com/user-attachments/assets/6b6c1e63-8d2a-4835-8249-a2dd91779fa8

<p align="center">
  <a href="./README.md">中文</a> ·
  <a href="https://dianwo.cc">Website</a> ·
  <a href="https://dianwo.cc/docs">Docs</a> ·
  <a href="https://dianwo.cc/download">Download</a> ·
  <a href="https://github.com/xuerzong/dianwo/issues">Issues</a>
</p>

## Download

| Platform              | Download                                         |
| --------------------- | ------------------------------------------------ |
| macOS (Apple Silicon) | [Download DMG](https://dianwo.cc/download)       |
| Windows (x64)         | [Download installer](https://dianwo.cc/download) |
| Android (arm64)       | [Download APK](https://dianwo.cc/download)       |
| Chrome / Edge         | [Download extension](https://dianwo.cc/download) |
| iOS                   | Coming soon                                      |

See [GitHub Releases](https://github.com/xuerzong/dianwo/releases) for previous versions and all release assets.

> The spaCy and Kokoro models are not bundled in the installer. They are downloaded on demand on first launch and can then be used offline.

## Core Flow

1. **Create a sentence**: enter an English sentence and split it into grammatical chunks.
2. **Practice in chunks**: type chunk by chunk, then cumulative phrases, and finally the whole sentence.
3. **Review with FSRS**: let spaced repetition schedule words, phrases, and sentence reviews.

## Features

- 🧩 **Grammar-based chunking**: analyze sentence structure with a Rust-native spaCy pipeline and break long sentences into easier parts.
- 🤖 **AI learning material**: connect an OpenAI-compatible model to generate phonetics, meanings, word forms, collocations, and examples.
- 🔊 **Local speech**: synthesize words, chunks, and sentences locally with Kokoro ONNX.
- ⌨️ **Typing practice**: practice spelling in the order of chunks, cumulative chunks, and full sentences.
- 🔁 **Spaced repetition**: built-in FSRS scheduling for words, sentences, and phrases.
- 🌐 **Browser extension**: select English words or sentences on any web page and save them to Dianwo.
- 🛠️ **MCP support**: local stdio MCP and remote HTTP MCP for AI clients.
- 📴 **Local-first**: models and learning data stay on your device; no account required.
- ☁️ **Optional cloud sync**: sync collections, content, and review progress across devices when enabled.
- 🐳 **Self-hostable backend**: run the sync, auth, and web backend with Docker Compose.

## Why Dianwo

- **Local-first, not a cloud wrapper**: no login required by default, and learning data is not uploaded to third-party servers.
- **Actually works offline**: chunking and speech models run locally.
- **More than flashcards**: practice grammar, chunk-by-chunk typing, and full-sentence production.
- **AI is optional**: core learning works without an LLM; configure one when you want generated study material.
- **Your data stays yours**: export/import offline packages and self-host the sync backend.
- **Open source and controllable**: desktop app, browser extension, web, and server code live in one repository.

## Tech Stack

- **Desktop**: Tauri 2 + React + TypeScript
- **Local backend**: Rust + SQLite
- **Sentence analysis**: Rust-native spaCy tokenization and dependency parsing
- **Local speech**: Kokoro ONNX + eSpeak phonemizer
- **Spaced repetition**: FSRS
- **Browser extension**: Chrome Extension Manifest V3
- **Cloud services**: Next.js + Docker Compose

```text
React + TypeScript (Tauri WebView)
        ↓ Tauri IPC
Rust Backend
  ├─ SQLite local storage
  ├─ Sentence chunking (spaCy)
  ├─ Local speech (Kokoro)
  ├─ Model downloads
  └─ Optional sync / MCP
```

## Requirements

- Node.js 20+
- Rust (stable, including `cargo`)
- Tauri system dependencies for macOS / Windows / Linux

## Development

```bash
npm install

npm run tauri dev
```

## Build

```bash
# macOS / Windows desktop
npm run release

# Android (APK + AAB)
npm run release:android
```

## Self-hosted Sync

| Option | Description                                                                                                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Docker | Start with `docker/docker-compose.yml`; see [web/README.md](./web/README.md) for environment variables and deployment details.                                                                                     |
| Vercel | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fxuerzong%2Fdianwo&project-name=dianwo-web&repository-name=dianwo-web&root-directory=web) |

## Contributing

Issues and pull requests are welcome:

- Report bugs or request features: [GitHub Issues](https://github.com/xuerzong/dianwo/issues)
- Before contributing code, read [AGENTS.md](./AGENTS.md)
- For larger changes, please open an issue to discuss the approach first

If Dianwo helps you, please consider giving it a Star ⭐ and sharing it with other English learners.

## License

[AGPL-3.0](./LICENSE)
