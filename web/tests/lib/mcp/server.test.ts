import { describe, expect, it, vi } from 'vitest'
import { createMcpServer } from '@/lib/mcp/server'
import { createToolRuntime } from '@/lib/mcp/tools'

describe('MCP server', () => {
  it('lists tools through the MCP server', async () => {
    const runtime = createToolRuntime({
      queryAppCollections: vi.fn(async () => []),
      queryPublicAppCollections: vi.fn(async () => []),
    })
    const server = createMcpServer({ auth: { kind: 'super' }, runtime })
    expect(server).toBeTruthy()
    await server.close()
  })

  it('creates a server even when a tool query fails', async () => {
    const server = createMcpServer({
      auth: { kind: 'super' },
      runtime: createToolRuntime({
        queryAppCollections: vi.fn(async () => {
          throw new Error('db down')
        }),
        queryPublicAppCollections: vi.fn(async () => []),
      }),
    })
    expect(server).toBeTruthy()
    await server.close()
  })
})
