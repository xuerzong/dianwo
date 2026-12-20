# Chunker

基于 FastAPI + spaCy 的分词服务，仅包含桌面端和同步接口使用的 spaCy 接口。

## 接口

- `GET /health`：健康检查与模型列表
- `POST /chunk`：按长度分句或按语法角色分块，支持 `en` / `zh`

## 启动

```bash
./start.sh
```

需要 Python 3.13+ 与 [uv](https://docs.astral.sh/uv/)。
