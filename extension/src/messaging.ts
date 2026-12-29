import type { ApiResponse, BackgroundRequest } from './shared'

export const sendMessage = async <T>(message: BackgroundRequest): Promise<ApiResponse<T>> => {
  try {
    const response = (await chrome.runtime.sendMessage(message)) as ApiResponse<T> | undefined
    if (!response || typeof response !== 'object' || !('ok' in response)) {
      return {
        ok: false,
        error: { code: 'no_response', message: '扩展后台无响应，请刷新页面后重试' },
      }
    }
    return response
  } catch {
    return {
      ok: false,
      error: { code: 'disconnected', message: '扩展已更新或重新加载，请刷新页面后重试' },
    }
  }
}
