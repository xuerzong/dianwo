import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { GET as getMcp, POST as postMcp } from '@/app/api/v1/mcp/route'
import { GET as getMcpAlias, POST as postMcpAlias } from '@/app/mcp/route'

describe('MCP API routes', () => {
  it('rejects unauthorized MCP posts and method mismatches', async () => {
    expect(getMcp().status).toBe(405)
    expect((await postMcp(new NextRequest('http://localhost/api/v1/mcp', { method: 'POST' }))).status).toBe(
      401
    )
  })

  it('exposes the MCP alias route', async () => {
    expect(getMcpAlias().status).toBe(405)
    const aliasPost = await postMcpAlias(new NextRequest('http://localhost/mcp', { method: 'POST' }))
    expect(aliasPost.status).toBe(401)
  })
})
