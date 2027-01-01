import { CONFIG_STORAGE_KEY, getConfig, normalizeBaseUrl, saveConfig } from './config'
import { isValidEnglishSentence, normalizeSentence } from './sentence'
import {
  MAX_SENTENCE_LENGTH,
  type ApiErrorPayload,
  type ApiResponse,
  type BackgroundRequest,
  type Collection,
  type CollectionsPayload,
  type CreateSentencePayload,
  type ExtensionConfig,
} from './shared'

const CONTEXT_MENU_ID = 'dianwo-add-sentence'

class ExtensionError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'ExtensionError'
    this.code = code
  }
}

const toErrorPayload = (error: unknown): ApiErrorPayload => {
  if (error instanceof ExtensionError) {
    return { code: error.code, message: error.message }
  }
  if (error instanceof Error && error.message) {
    return { code: 'unknown_error', message: error.message }
  }
  return { code: 'unknown_error', message: '发生未知错误' }
}

const ensureConfigured = (config: ExtensionConfig): void => {
  if (!config.userId || !config.accessToken) {
    throw new ExtensionError('missing_config', '请先在扩展设置中配置用户 ID 和 Access Token')
  }
}

interface JsonRpcResponse {
  result?: unknown
  error?: { code?: number; message?: string }
}

const parseRpcBody = (raw: string): JsonRpcResponse | null => {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  try {
    return JSON.parse(trimmed) as JsonRpcResponse
  } catch {
    // Fall through and try parsing an SSE response.
  }
  const dataLines = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean)
  for (let index = dataLines.length - 1; index >= 0; index -= 1) {
    const line = dataLines[index]
    if (!line || line === '[DONE]') {
      continue
    }
    try {
      return JSON.parse(line) as JsonRpcResponse
    } catch {
      // Try the previous event.
    }
  }
  return null
}

interface McpTextContent {
  type?: string
  text?: string
}

interface McpToolCallResult {
  isError?: boolean
  content?: McpTextContent[]
}

let requestSequence = 0
const endpointCache = new Map<string, string>()

type ToolAttempt<T> = { ok: true; data: T } | { ok: false; retry: boolean; error: ExtensionError }

const tryCallTool = async <T>(
  endpoint: string,
  requestId: number,
  config: ExtensionConfig,
  name: string,
  args: Record<string, unknown>
): Promise<ToolAttempt<T>> => {
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'x-user-id': config.userId,
        'x-access-token': config.accessToken,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: requestId,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    })
  } catch {
    return {
      ok: false,
      retry: false,
      error: new ExtensionError('network_error', `无法连接到服务器：${endpoint}`),
    }
  }

  const raw = await response.text()
  const payload = parseRpcBody(raw)

  if (response.status === 404 || response.status === 405) {
    return {
      ok: false,
      retry: true,
      error: new ExtensionError('endpoint_not_found', `接口不存在：${endpoint}`),
    }
  }

  if (!response.ok) {
    const message = payload?.error?.message
    if (response.status === 401) {
      return {
        ok: false,
        retry: false,
        error: new ExtensionError(
          'unauthorized',
          message ?? '认证失败，请检查用户 ID 和 Access Token'
        ),
      }
    }
    return {
      ok: false,
      retry: false,
      error: new ExtensionError('http_error', message ?? `请求失败（${response.status}）`),
    }
  }

  if (!payload) {
    return {
      ok: false,
      retry: true,
      error: new ExtensionError('invalid_response', '服务器返回了无法解析的响应'),
    }
  }
  if (payload.error) {
    return {
      ok: false,
      retry: false,
      error: new ExtensionError('mcp_error', payload.error.message ?? 'MCP 服务返回错误'),
    }
  }

  const result = payload.result as McpToolCallResult | undefined
  const textContent = result?.content?.find((item) => item.type === 'text')?.text
  if (!textContent) {
    return {
      ok: false,
      retry: false,
      error: new ExtensionError('invalid_response', 'MCP 工具返回了空结果'),
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(textContent)
  } catch {
    parsed = null
  }

  if (result?.isError) {
    const errorMessage =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? (parsed as { error?: { message?: string } }).error?.message
        : undefined
    return {
      ok: false,
      retry: false,
      error: new ExtensionError('tool_error', errorMessage ?? textContent),
    }
  }

  if (parsed && typeof parsed === 'object') {
    const data = parsed as { ok?: boolean; error?: { code?: string; message?: string } }
    if (data.ok === false) {
      return {
        ok: false,
        retry: false,
        error: new ExtensionError(
          data.error?.code ?? 'tool_error',
          data.error?.message ?? '操作失败'
        ),
      }
    }
    return { ok: true, data: data as T }
  }

  return {
    ok: false,
    retry: false,
    error: new ExtensionError('invalid_response', 'MCP 工具返回了无法解析的数据'),
  }
}

const callTool = async <T>(
  config: ExtensionConfig,
  name: string,
  args: Record<string, unknown>
): Promise<T> => {
  ensureConfigured(config)
  const base = normalizeBaseUrl(config.baseUrl)
  const cachedEndpoint = endpointCache.get(base)
  const candidates = [`${base}/v1/mcp`, `${base}/api/v1/mcp`, `${base}/mcp`]
  const endpoints = (cachedEndpoint ? [cachedEndpoint, ...candidates] : candidates).filter(
    (value, index, array) => array.indexOf(value) === index
  )
  requestSequence += 1
  const requestId = requestSequence
  let lastError: ExtensionError | null = null

  for (const endpoint of endpoints) {
    const attempt = await tryCallTool<T>(endpoint, requestId, config, name, args)
    if (attempt.ok) {
      endpointCache.set(base, endpoint)
      return attempt.data
    }
    lastError = attempt.error
    if (!attempt.retry) {
      throw attempt.error
    }
  }

  throw lastError ?? new ExtensionError('network_error', `无法连接到服务器：${base}`)
}

const listCollections = async (config: ExtensionConfig): Promise<CollectionsPayload> => {
  const result = await callTool<{ collections?: Collection[] }>(config, 'list_collections', {
    limit: 100,
  })
  const collections = (Array.isArray(result.collections) ? result.collections : []).filter(
    (collection) => collection.role === 'owner'
  )
  return {
    collections,
    defaultCollectionId: collections.some(
      (collection) => collection.id === config.defaultCollectionId
    )
      ? config.defaultCollectionId
      : '',
  }
}

const createSentence = async (
  config: ExtensionConfig,
  payload: CreateSentencePayload
): Promise<{ id: string }> => {
  const text = normalizeSentence(payload.text ?? '')
  if (!text) {
    throw new ExtensionError('invalid_sentence', '请输入要添加的英文句子')
  }
  if (text.length > MAX_SENTENCE_LENGTH) {
    throw new ExtensionError('invalid_sentence', `句子过长，最多 ${MAX_SENTENCE_LENGTH} 个字符`)
  }
  if (!isValidEnglishSentence(text)) {
    throw new ExtensionError('invalid_sentence', '请选择包含英文单词的句子')
  }

  const collectionId = (payload.collectionId ?? '').trim() || config.defaultCollectionId
  if (!collectionId) {
    throw new ExtensionError('missing_collection', '请先选择要加入的集合')
  }

  const translation = payload.translation?.trim()
  const args: Record<string, unknown> = {
    text,
    collection_ids: [collectionId],
  }
  if (translation) {
    args.translation = translation
  }

  const result = await callTool<{ content?: { id?: string } }>(config, 'create_sentence', args)
  return { id: result.content?.id ?? '' }
}

const registerContextMenu = () => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: '添加所选句子到 Dianwo',
      contexts: ['selection'],
    })
  })
}

const syncActionState = async (): Promise<void> => {
  const config = await getConfig()
  const state = config.enabled ? 'on' : 'off'
  await chrome.action.setIcon({
    path: {
      16: `icons/action-${state}-16.png`,
      32: `icons/action-${state}-32.png`,
      48: `icons/action-${state}-48.png`,
      128: `icons/action-${state}-128.png`,
    },
  })
  await chrome.action.setTitle({
    title: config.enabled ? 'Dianwo' : 'Dianwo（已关闭）',
  })
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenu()
  syncActionState().catch(() => {})
})

chrome.runtime.onStartup.addListener(() => {
  syncActionState().catch(() => {})
})

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[CONFIG_STORAGE_KEY]) {
    return
  }
  syncActionState().catch(() => {})
})

syncActionState().catch(() => {})

const sendShowPanel = async (tabId: number, text: string): Promise<void> => {
  const message = { type: 'show-panel', text } satisfies BackgroundRequest
  try {
    await chrome.tabs.sendMessage(tabId, message)
  } catch {
    // Tabs opened before the extension was installed or reloaded have no content script yet.
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] })
      await chrome.tabs.sendMessage(tabId, message)
    } catch {
      // Restricted pages such as chrome:// cannot run content scripts.
    }
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !tab?.id) {
    return
  }
  const text = normalizeSentence(info.selectionText ?? '')
  if (!text || !tab.id) {
    return
  }
  const tabId = tab.id
  getConfig()
    .then((config) => {
      if (!config.enabled) {
        return
      }
      return sendShowPanel(tabId, text)
    })
    .catch(() => {})
})

const handleRequest = async (message: BackgroundRequest): Promise<ApiResponse<unknown>> => {
  switch (message.type) {
    case 'get-config': {
      const config = await getConfig()
      return { ok: true, data: config }
    }
    case 'save-config': {
      const config = await saveConfig(message.config)
      return { ok: true, data: config }
    }
    case 'list-collections': {
      const config = await getConfig()
      const payload = await listCollections(config)
      return { ok: true, data: payload }
    }
    case 'create-sentence': {
      const config = await getConfig()
      if (!config.enabled) {
        throw new ExtensionError('disabled', '扩展已关闭，请在弹窗中重新开启')
      }
      const result = await createSentence(config, message.payload)
      return { ok: true, data: result }
    }
    case 'open-options': {
      await chrome.runtime.openOptionsPage()
      return { ok: true, data: null }
    }
    default: {
      throw new ExtensionError('unknown_request', '未知的请求类型')
    }
  }
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!message || typeof message !== 'object' || !('type' in message)) {
    return false
  }
  const request = message as BackgroundRequest
  if (request.type === 'show-panel') {
    return false
  }

  handleRequest(request)
    .then((response) => {
      sendResponse(response)
    })
    .catch((error) => {
      sendResponse({ ok: false, error: toErrorPayload(error) } satisfies ApiResponse<never>)
    })
  return true
})
