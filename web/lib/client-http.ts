export const readResponseErrorMessage = async (
  response: Response,
  fallback?: string
): Promise<string> => {
  const text = await response.text().catch(() => '')
  if (!text) {
    return fallback ?? `请求失败（HTTP ${response.status}）`
  }
  try {
    const data = JSON.parse(text) as { message?: unknown }
    if (typeof data.message === 'string' && data.message.trim()) {
      return data.message.trim()
    }
  } catch {
    // Fall through to raw text.
  }
  return text.slice(0, 300)
}

export const readJsonPayload = async (response: Response): Promise<unknown> => {
  try {
    return await response.json()
  } catch {
    return null
  }
}
