---
name: dianwo
description: 使用 Dianwo 英语桌面应用的本地词库导入和查询单词、短语和句子，支持 CLI 与 MCP 两种方式。
---

# Dianwo 英语 Skill

Dianwo 是一款本地运行的英语学习桌面应用，数据保存在本机 SQLite 数据库中。
你可以通过 CLI 或 MCP 把单词、短语、句子导入 Dianwo，也可以读取现有词库内容。

## 数据位置

CLI 和 MCP 默认与桌面应用共享同一个数据目录：

- macOS：`~/Library/Application Support/me.xuco.dianwo`
- Windows：`%APPDATA%\me.xuco.dianwo`
- Linux：`$XDG_DATA_HOME/me.xuco.dianwo` 或 `~/.local/share/me.xuco.dianwo`

可以通过以下环境变量覆盖：

- `DIANWO_APP_DATA_DIR`：应用数据根目录
- `DIANWO_DATA_DIR`：数据目录（包含 `dianwo.db`）
- `DIANWO_DATABASE`：SQLite 数据库路径
- `DIANWO_MODEL_DIR`：模型目录

## 命令入口与安装

如果使用支持 Agent Skills 的客户端，可以通过 skills CLI 全局安装本 skill：

```bash
npx skills add xuerzong/dianwo-english --skill dianwo -g
```

CLI 和 MCP 服务都内嵌在 Dianwo 桌面应用的可执行文件中，不需要单独下载服务端。

- 如果终端中已经有 `dianwo` 命令，可以直接使用本文下面的 `dianwo ...` 示例。
- 如果只安装了桌面 App，安装器通常不会把命令加入 `PATH`。此时把示例中的 `dianwo` 替换成应用可执行文件的完整路径即可，例如：
  - macOS：`/Applications/Dianwo.app/Contents/MacOS/Dianwo`
  - Windows：`C:\Users\<用户名>\AppData\Local\Dianwo\Dianwo.exe`
  - 从源码构建：`desktop/target/release/dianwo-desktop`
- macOS / Linux 也可以创建别名或软链接：
  ```bash
  ln -s "/Applications/Dianwo.app/Contents/MacOS/Dianwo" ~/.local/bin/dianwo
  ```
- 从源码使用时，也可以安装为全局命令：
  ```bash
  cargo install --path desktop --locked
  ```

## CLI 导入

在 Dianwo 可执行文件后追加子命令即可使用 CLI，不会启动图形界面。下文中用 `dianwo` 表示该可执行文件，若本机没有该命令请使用完整路径。

### 导入单词

```bash
# 导入单个单词
dianwo import word apple --meaning 苹果 --phonetic /ˈæpəl/ --collection 基础词汇

# 从 JSON 文件导入
dianwo import words words.json --collection 基础词汇

# 从文本/CSV/TSV 文件导入（每行一个条目）
dianwo import words words.txt --collection 基础词汇
```

JSON 示例：

```json
[
  {
    "word": "apple",
    "phonetic": "/ˈæpəl/",
    "meaning": "苹果",
    "inflections": [{ "label": "复数", "form": "apples" }],
    "collocations": [
      {
        "phrase": "eat an apple",
        "meaning": "吃苹果",
        "examples": [
          { "sentence": "I eat an apple every day.", "translation": "我每天吃一个苹果。" }
        ]
      }
    ]
  },
  "banana"
]
```

### 导入短语

```bash
dianwo import phrase "look forward to" --meaning "期待" --collection 常用短语
dianwo import phrases phrases.json --collection 常用短语
```

短语条目同样使用 `word` 字段（也兼容 `text`、`phrase`），并可使用
`meaning`、`examples` 等字段：

```json
[
  {
    "phrase": "look forward to",
    "meaning": "期待；盼望",
    "examples": [
      {
        "sentence": "I look forward to seeing you.",
        "translation": "我期待见到你。"
      }
    ]
  }
]
```

### 导入句子

```bash
dianwo import sentence "I like apples." --translation "我喜欢苹果。" --collection 口语
dianwo import sentences sentences.json --collection 口语
dianwo import sentences sentences.tsv --format tsv --collection 口语
```

句子 JSON 示例：

```json
[
  {
    "text": "I like apples.",
    "translation": "我喜欢苹果。",
    "chunks": ["I like", "apples."],
    "chunk_translations": ["我喜欢", "苹果。"]
  },
  {
    "text": "What are you doing?",
    "translation": "你在做什么？"
  }
]
```

如果本机尚未下载分词模型，或者传入 `--no-chunk`，句子会按整句单个分块导入，
之后仍可在桌面应用中重新分块。

### 支持的格式

- `json`：字符串数组、对象数组，或包含 `items` / `words` / `phrases` / `sentences` 字段的对象
- `ndjson` / `jsonl`：每行一个 JSON 条目
- `csv` / `tsv`：支持表头，单词可为 `word,meaning,phonetic,kind,collection`，
  句子可为 `text,translation,voice,speed,collection,chunks,chunk_translations`
- `text`：每行一个条目，可用 Tab 分隔释义或翻译

导入结果默认输出中文摘要；加 `--json` 可输出机器可读的 JSON 报告。
同一集合中已存在的单词、短语或句子会跳过，已存在的条目在提供新字段时会更新。

## Deep Link

桌面应用注册了 `dianwo://` 协议，可用于直接打开指定页面：

- `dianwo://home` → 首页
- `dianwo://collections` → 集合列表
- `dianwo://collections/<id>` → 集合详情
- `dianwo://words/new`、`dianwo://words/<id>`、`dianwo://words/<id>/edit` → 单词页面
- `dianwo://sentences/new`、`dianwo://sentences/<id>`、`dianwo://sentences/<id>/edit` → 句子页面
- `dianwo://practice/<id>` → 句子练习
- `dianwo://review` → 复习
- `dianwo://spell` → 拼写练习

## MCP 服务

Dianwo 内置基于 stdio 的 MCP 服务，不需要额外安装独立的 CLI 或服务端：

```bash
dianwo mcp
```

如果本机没有全局 `dianwo` 命令，直接使用应用可执行文件的完整路径：

```bash
"/Applications/Dianwo.app/Contents/MacOS/Dianwo" mcp
```

生成可直接粘贴到 MCP 客户端配置中的 JSON：

```bash
dianwo mcp-config
```

配置示例（`command` 填写应用可执行文件的实际完整路径）：

```json
{
  "mcpServers": {
    "dianwo": {
      "command": "/path/to/Dianwo",
      "args": ["mcp"]
    }
  }
}
```

OpenCode V2 的项目配置示例（`opencode.json` 或 `.opencode/opencode.json`）：

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "dianwo": {
        "type": "local",
        "command": ["/path/to/Dianwo", "mcp"]
      }
    }
  }
}
```

可用工具：

- `import_words`：批量导入单词
- `import_phrases`：批量导入短语
- `import_sentences`：批量导入句子
- `list_words`：列出或搜索单词/短语
- `get_word`：按 ID 或文本获取单词详情
- `list_sentences`：列出句子
- `get_sentence`：按 ID 获取句子
- `list_collections`：列出集合
- `open_dianwo`：打开 Dianwo 桌面应用并跳转到指定页面，参数 `route` 支持
  `/`、`/collections`、`/collections/<id>`、`/words/<id>`、`/sentences/<id>`、`/review`、`/spell` 等路径，也支持直接传 `dianwo://` URL

CLI 也可以直接打开指定页面：

```bash
dianwo open /review
dianwo open dianwo://collections/1
```

可用资源：

- `dianwo://words`
- `dianwo://sentences`
- `dianwo://collections`

导入成功后，重新打开或刷新 Dianwo 桌面应用即可看到新内容。
