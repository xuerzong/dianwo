import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/server', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

vi.mock('@/lib/db/queries/user', () => ({
  queryUserById: vi.fn(),
  queryUserByUnionId: vi.fn(),
  queryUserByIdOrUnionId: vi.fn(),
  queryUserAccessToken: vi.fn(),
}))

import { auth } from '@/lib/auth/server'
import { queryUserAccessToken, queryUserByIdOrUnionId } from '@/lib/db/queries/user'
import { authenticateMcpRequest } from '@/lib/mcp/auth'

const originalEnv = { ...process.env }

afterEach(() => {
  process.env.SUPER_TOKEN = originalEnv.SUPER_TOKEN
  process.env.MCP_API_KEY = originalEnv.MCP_API_KEY
  process.env.MCP_USER_ID = originalEnv.MCP_USER_ID
})

describe('MCP authentication', () => {
  it('returns null when no credentials are present', async () => {
    await expect(authenticateMcpRequest(new Request('http://localhost/mcp'))).resolves.toBeNull()
  })

  it('accepts a matching SUPER_TOKEN', async () => {
    process.env.SUPER_TOKEN = 'super-secret'
    const request = new Request('http://localhost/mcp', {
      headers: { authorization: 'Bearer super-secret' },
    })
    await expect(authenticateMcpRequest(request)).resolves.toEqual({ kind: 'super' })
  })

  it('resolves a user from access token headers', async () => {
    vi.mocked(queryUserByIdOrUnionId).mockResolvedValue({
      id: 'user-1',
      accessToken: null,
    } as Awaited<ReturnType<typeof queryUserByIdOrUnionId>>)
    vi.mocked(queryUserAccessToken).mockResolvedValue({
      id: 'tok-1',
    } as Awaited<ReturnType<typeof queryUserAccessToken>>)

    const request = new Request('http://localhost/mcp', {
      headers: {
        'x-user-id': 'user-1',
        'x-access-token': 'dwa_token',
      },
    })
    await expect(authenticateMcpRequest(request)).resolves.toEqual({
      kind: 'user',
      userId: 'user-1',
    })
  })

  it('falls back to a bearer session token', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue({
      user: { id: 'user-2' },
    } as Awaited<ReturnType<typeof auth.api.getSession>>)
    const request = new Request('http://localhost/mcp', {
      headers: { authorization: 'Bearer session-token' },
    })
    await expect(authenticateMcpRequest(request)).resolves.toEqual({
      kind: 'user',
      userId: 'user-2',
    })
  })

  it('covers MCP auth failures', async () => {
    process.env.MCP_API_KEY = 'mcp-key'
    delete process.env.MCP_USER_ID
    await expect(
      authenticateMcpRequest(
        new Request('http://localhost/mcp', { headers: { authorization: 'Bearer mcp-key' } })
      )
    ).rejects.toMatchObject({ statusCode: 500 })

    process.env.MCP_USER_ID = 'missing-user'
    vi.mocked(queryUserByIdOrUnionId).mockResolvedValueOnce(
      null as unknown as Awaited<ReturnType<typeof queryUserByIdOrUnionId>>
    )
    await expect(
      authenticateMcpRequest(
        new Request('http://localhost/mcp', { headers: { 'x-api-key': 'mcp-key' } })
      )
    ).rejects.toMatchObject({ statusCode: 401 })

    const incomplete = await authenticateMcpRequest(new Request('http://localhost/mcp?userId=user-1'))
    expect(incomplete).toBeNull()
  })
})
