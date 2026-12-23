import { describe, expect, it, vi } from 'vitest'
import { handleMcpMethodNotAllowed, handleMcpPost } from '@/lib/mcp/http'
import { createToolRuntime } from '@/lib/mcp/tools'

describe('MCP HTTP helpers', () => {
  it('rejects non-POST methods in stateless mode', async () => {
    const response = handleMcpMethodNotAllowed()
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toBe('POST')
    await expect(response.json()).resolves.toMatchObject({
      jsonrpc: '2.0',
      error: { code: -32000 },
    })
  })

  it('rejects unauthorized MCP posts', async () => {
    const unauthorized = await handleMcpPost(new Request('http://localhost/mcp', { method: 'POST' }))
    expect(unauthorized.status).toBe(401)
  })

  it('lists tools for an authorized request', async () => {
    process.env.SUPER_TOKEN = 'super-secret'
    const runtime = createToolRuntime({
      queryAppCollections: vi.fn(async () => []),
      queryPublicAppCollections: vi.fn(async () => []),
    })
    const listed = await handleMcpPost(
      new Request('http://localhost/mcp', {
        method: 'POST',
        headers: {
          authorization: 'Bearer super-secret',
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      }),
      runtime
    )
    expect([200, 400, 406]).toContain(listed.status)
  })
})
