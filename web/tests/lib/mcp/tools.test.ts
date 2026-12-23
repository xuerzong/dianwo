import { describe, expect, it, vi } from 'vitest'
import { ResponseError } from '@/lib/error/response'
import {
  createToolRuntime,
  formatZodError,
  runToolSafely,
  type McpToolDeps,
} from '@/lib/mcp/tools'
import { z } from 'zod'

const collection = {
  id: 'col-1',
  name: '官方词本',
  color: '#3d8bff',
  owner_id: '',
  visibility: 'public' as const,
  role: 'public' as const,
  editable: false,
  sentence_count: 1,
  word_count: 2,
  add_count: 0,
  forked_from_collection_id: null,
  forked_from_owner_id: null,
  forked_from_owner_name: null,
  share_id: null,
  created_at: '2026-12-21T00:00:00.000Z',
  updated_at: '2026-12-21T00:00:00.000Z',
}

const content = {
  id: 'ct-1',
  owner_id: 'user-1',
  visibility: 'private' as const,
  editable: true,
  kind: 'word' as const,
  collections: [],
  text: 'apple',
  lemma: 'apple',
  text_hash: 'hash',
  translation: '苹果',
  practice_count: 0,
  last_practiced_at: null,
  best_accuracy: null,
  meta: {
    language: 'en',
    phonetic: null,
    upos: null,
    senses: [],
    generated_at: null,
    inflections: [],
    collocations: [],
    examples: [],
    chunks: [],
    units: [],
  },
  card: null,
  created_at: '2026-12-21T00:00:00.000Z',
  updated_at: '2026-12-21T00:00:00.000Z',
}

const createDeps = (): McpToolDeps => ({
  createAppContent: vi.fn(async () => content),
  createPublicAppContent: vi.fn(async () => ({
    ...content,
    owner_id: null,
    visibility: 'public' as const,
  })),
  createPublicAppCollection: vi.fn(async () => collection),
  queryAppCollection: vi.fn(async () => collection),
  queryAppCollections: vi.fn(async () => [
    { ...collection, role: 'owner' as const, owner_id: 'user-1' },
  ]),
  queryPublicAppCollections: vi.fn(async () => [collection]),
  queryAppContents: vi.fn(async () => [content]),
  queryCommunityContents: vi.fn(async () => ({
    items: [{ ...content, owner_id: null, visibility: 'public' as const }],
    total: 1,
    limit: 20,
    offset: 0,
  })),
  generateWordDetails: vi.fn(async () => ({
    phonetic: '/ˈæpl/',
    meaning: '苹果',
    senses: [],
    inflections: [{ label: '复数', form: 'apples' }],
    collocations: [],
    examples: [],
  })),
  previewAppChunks: vi.fn(async () => ({
    text: 'I have a dream.',
    chunks: [
      {
        index: 0,
        text: 'I have a dream.',
        translation: null,
        role: 'other',
        role_label: '其他',
        start_char: 0,
        end_char: 15,
      },
    ],
    units: [
      {
        index: 0,
        text: 'I have a dream.',
        kind: 'full' as const,
        sentence_index: 0,
        chunk_indexes: [0],
      },
    ],
    sentence_count: 1,
  })),
  translateSentence: vi.fn(async () => ({
    translation: '我有一个梦想。',
    chunk_translations: ['我有一个梦想。'],
  })),
  logger: { error: vi.fn() },
})

describe('MCP tools', () => {
  it('lists collections for users and super tokens', async () => {
    const deps = createDeps()
    const runtime = createToolRuntime(deps)
    const userResult = await runToolSafely(runtime, { kind: 'user', userId: 'user-1' }, 'list_collections', {})
    expect(userResult).toMatchObject({ isError: false })
    expect(deps.queryAppCollections).toHaveBeenCalledWith('user-1')

    const superResult = await runToolSafely(runtime, { kind: 'super' }, 'list_collections', {})
    expect(superResult).toMatchObject({ isError: false })
    expect(deps.queryPublicAppCollections).toHaveBeenCalled()
  })

  it('queries public collections and public collection contents with limits', async () => {
    const deps = createDeps()
    const runtime = createToolRuntime(deps)
    const listed = await runToolSafely(
      runtime,
      { kind: 'user', userId: 'user-1' },
      'list_public_collections',
      { query: '官方', limit: 100 }
    )
    expect(listed).toMatchObject({
      isError: false,
      result: { ok: true, count: 1, total: 1 },
    })
    const tooLarge = await runToolSafely(
      runtime,
      { kind: 'user', userId: 'user-1' },
      'list_public_collections',
      { limit: 101 }
    )
    expect(tooLarge).toMatchObject({ isError: true, error: { code: 'INVALID_ARGUMENTS' } })

    const detail = await runToolSafely(
      runtime,
      { kind: 'user', userId: 'user-1' },
      'list_public_contents',
      { collection_id: 'col-1' }
    )
    expect(detail).toMatchObject({ isError: false, result: { ok: true, count: 1, total: 1 } })
    expect(deps.queryAppCollection).toHaveBeenCalledWith(null, 'col-1')
    expect(deps.queryCommunityContents).toHaveBeenCalledWith(null, {
      query: undefined,
      kind: undefined,
      collection_id: 'col-1',
      limit: 20,
      offset: 0,
    })

    deps.queryAppCollection = vi.fn(async () => null)
    const missingRuntime = createToolRuntime(deps)
    const missing = await runToolSafely(
      missingRuntime,
      { kind: 'user', userId: 'user-1' },
      'list_public_contents',
      { collection_id: 'missing' }
    )
    expect(missing).toMatchObject({
      isError: true,
      error: { code: 'COLLECTION_NOT_FOUND' },
    })
  })

  it('creates a public collection only with SUPER_TOKEN', async () => {
    const deps = createDeps()
    const runtime = createToolRuntime(deps)
    const denied = await runToolSafely(
      runtime,
      { kind: 'user', userId: 'user-1' },
      'create_collection',
      { name: '新集合' }
    )
    expect(denied).toMatchObject({
      isError: true,
      error: { code: 'FORBIDDEN' },
    })

    const created = await runToolSafely(runtime, { kind: 'super' }, 'create_collection', {
      name: '新集合',
    })
    expect(created).toMatchObject({ isError: false })
    expect(deps.createPublicAppCollection).toHaveBeenCalled()
  })

  it('creates a word and fills missing details when auto_fill is on', async () => {
    const deps = createDeps()
    const runtime = createToolRuntime(deps)
    const result = await runToolSafely(
      runtime,
      { kind: 'user', userId: 'user-1' },
      'create_word',
      {
        text: 'apple',
        senses: [{ upos: 'noun', translation: '苹果' }],
        auto_fill: true,
      }
    )
    expect(result).toMatchObject({ isError: false })
    expect(deps.generateWordDetails).toHaveBeenCalled()
    expect(deps.createAppContent).toHaveBeenCalled()
  })

  it('creates a sentence and auto-fills chunks', async () => {
    const deps = createDeps()
    const runtime = createToolRuntime(deps)
    const result = await runToolSafely(
      runtime,
      { kind: 'user', userId: 'user-1' },
      'create_sentence',
      { text: 'I have a dream.', auto_fill: true }
    )
    expect(result).toMatchObject({ isError: false })
    expect(deps.previewAppChunks).toHaveBeenCalled()
    expect(deps.translateSentence).toHaveBeenCalled()
  })

  it('returns structured errors for unknown tools and invalid arguments', async () => {
    const runtime = createToolRuntime(createDeps())
    await expect(
      runToolSafely(runtime, { kind: 'super' }, 'missing_tool', {})
    ).resolves.toMatchObject({
      isError: true,
      error: { code: 'TOOL_NOT_FOUND' },
    })
    await expect(
      runToolSafely(runtime, { kind: 'super' }, 'create_collection', { name: '' })
    ).resolves.toMatchObject({
      isError: true,
      error: { code: 'INVALID_ARGUMENTS' },
    })
  })

  it('maps ResponseError status codes', async () => {
    const deps = createDeps()
    deps.queryAppCollections = vi.fn(async () => {
      throw new ResponseError('集合不存在。', 404)
    })
    const runtime = createToolRuntime(deps)
    await expect(
      runToolSafely(runtime, { kind: 'user', userId: 'user-1' }, 'list_collections', {})
    ).resolves.toMatchObject({
      isError: true,
      error: { code: 'NOT_FOUND' },
    })
  })

  it('formats zod errors with paths', () => {
    const parsed = z.object({ name: z.string().min(1, '必填') }).safeParse({ name: '' })
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(formatZodError(parsed.error)).toContain('name：')
    }
  })
})
