import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { logger } from '@/lib/server/logger'
import { ResponseError } from '@/lib/error/response'
import { authenticateMcpRequest } from './auth'
import { createMcpServer } from './server'
import type { McpToolRuntime } from './tools'

const sendJsonRpcError = (
  status: number,
  code: number,
  message: string,
  headers: Record<string, string> = {}
): Response => {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code, message },
      id: null,
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    }
  )
}

export const handleMcpPost = async (
  request: Request,
  runtime?: McpToolRuntime
): Promise<Response> => {
  let auth
  try {
    auth = await authenticateMcpRequest(request)
  } catch (error) {
    if (error instanceof ResponseError) {
      return sendJsonRpcError(error.statusCode, -32001, error.message)
    }
    logger.error({ err: error }, 'mcp authentication failed')
    return sendJsonRpcError(500, -32603, '服务器内部错误')
  }

  if (!auth) {
    return sendJsonRpcError(
      401,
      -32001,
      '未授权：请通过 Authorization: Bearer <token> 或 x-api-key 请求头提供有效凭证。',
      { 'WWW-Authenticate': 'Bearer' }
    )
  }

  const server = createMcpServer({ auth, runtime })
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })

  try {
    await server.connect(transport)
    return await transport.handleRequest(request)
  } catch (error) {
    logger.error(
      { err: error, authKind: auth.kind, userId: auth.kind === 'user' ? auth.userId : undefined },
      'mcp request failed'
    )
    return sendJsonRpcError(500, -32603, '服务器内部错误')
  } finally {
    await transport.close().catch(() => undefined)
    await server.close().catch(() => undefined)
  }
}

export const createMcpPostHandler = () => {
  return (request: Request): Promise<Response> => {
    return handleMcpPost(request)
  }
}

export const handleMcpMethodNotAllowed = (): Response => {
  return sendJsonRpcError(405, -32000, '当前 MCP 服务为无状态模式，仅支持 POST 请求。', {
    Allow: 'POST',
  })
}
