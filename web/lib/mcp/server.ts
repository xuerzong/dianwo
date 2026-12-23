import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type CallToolResult,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js'
import { createToolRuntime, runToolSafely, toolInputJsonSchema, type McpToolRuntime } from './tools'
import type { McpAuthContext } from './auth'

export interface CreateMcpServerOptions {
  auth: McpAuthContext
  runtime?: McpToolRuntime
}

const toTextResult = (data: unknown): CallToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
})

const toErrorResult = (code: string, message: string): CallToolResult => ({
  isError: true,
  content: [
    {
      type: 'text',
      text: JSON.stringify({ ok: false, error: { code, message } }, null, 2),
    },
  ],
})

export const createMcpServer = ({
  auth,
  runtime = createToolRuntime(),
}: CreateMcpServerOptions) => {
  const server = new Server(
    {
      name: 'dianwo',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
      instructions:
        '本服务用于在英语学习应用中创建和查询单词、短语和句子内容。建议先调用 list_collections 获取集合，再使用 create_collection / create_word / create_phrase / create_sentence 创建内容；可调用 list_public_collections 与 get_public_collection 浏览公共集合及其详情。使用 SUPER_TOKEN 时创建公共集合和公共内容，无需提供用户 ID 和 Access Token。',
    }
  )

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools: Tool[] = runtime.definitions.map((definition) => ({
      name: definition.name,
      description: definition.description,
      inputSchema: toolInputJsonSchema(definition.schema) as Tool['inputSchema'],
    }))
    return { tools }
  })

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params
    const outcome = await runToolSafely(runtime, auth, name, args)
    if (outcome.isError) {
      return toErrorResult(outcome.error.code, outcome.error.message)
    }
    return toTextResult(outcome.result)
  })

  return server
}
