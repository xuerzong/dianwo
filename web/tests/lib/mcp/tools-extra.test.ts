import { describe, expect, it, vi } from 'vitest'
import { createToolRuntime, runToolSafely, type McpToolDeps } from '@/lib/mcp/tools'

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
  kind: 'phrase' as const,
  collections: [],
  text: 'look up',
  lemma: 'look up',
  text_hash: 'hash',
  translation: '查阅',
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
  logger: { error: vi.fn() },
})

describe('MCP content tools', () => {
  it('lists contents and creates phrases with collection names', async () => {
    const deps = createDeps()
    const runtime = createToolRuntime(deps)
    await expect(
      runToolSafely(runtime, { kind: 'user', userId: 'user-1' }, 'list_contents', { query: 'look' })
    ).resolves.toMatchObject({ isError: false })
    await expect(
      runToolSafely(runtime, { kind: 'super' }, 'list_contents', { kind: 'phrase' })
    ).resolves.toMatchObject({ isError: false })
    await expect(
      runToolSafely(runtime, { kind: 'user', userId: 'user-1' }, 'create_phrase', {
        text: 'look up',
        collection_names: ['官方词本'],
      })
    ).resolves.toMatchObject({ isError: false })
    await expect(
      runToolSafely(runtime, { kind: 'super' }, 'create_word', {
        text: 'apple',
        senses: [{ upos: 'noun', translation: '苹果' }],
        collection_names: ['官方词本'],
      })
    ).resolves.toMatchObject({ isError: false })
  })

  it('creates sentences with manual chunks and reports missing collections', async () => {
    const deps = createDeps()
    const runtime = createToolRuntime(deps)
    await expect(
      runToolSafely(runtime, { kind: 'user', userId: 'user-1' }, 'create_sentence', {
        text: 'I have a dream.',
        translation: '我有一个梦想。',
        chunks: ['I have a dream.'],
      })
    ).resolves.toMatchObject({ isError: false })
    await expect(
      runToolSafely(runtime, { kind: 'user', userId: 'user-1' }, 'create_phrase', {
        text: 'look up',
        collection_names: ['不存在'],
      })
    ).resolves.toMatchObject({ isError: true })
  })
})
