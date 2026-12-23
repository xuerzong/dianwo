# Chunker

基于 FastAPI + spaCy 的英语分词服务，仅包含桌面端和同步接口使用的英语分块接口。

## 接口

- `GET /health`：健康检查与模型加载状态
- `POST /preview-chunks`：将英语句子按语法角色分块并生成练习单元，仅支持英语

## 启动

```bash
./start.sh
```

需要 Python 3.13+ 与 [uv](https://docs.astral.sh/uv/)。
