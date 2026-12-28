import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip

describeWithDatabase('desktop sync endpoint', () => {
  const schema = `test_sync_${randomUUID().replace(/-/g, '').slice(0, 12)}`
  const userId = `u_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const originalDatabaseUrl = process.env.DATABASE_URL
  let admin: Client
  let sync: typeof import('@/lib/db/mutations/sync')
  let mutations: typeof import('@/lib/db/mutations/app')

  beforeAll(async () => {
    if (!testDatabaseUrl) {
      return
    }
    admin = new Client({ connectionString: testDatabaseUrl })
    await admin.connect()
    await admin.query(`create schema "${schema}"`)
    await admin.query(`set search_path to "${schema}"`)
    const migrationSql = readFileSync(
      resolve(process.cwd(), 'drizzle/init.sql'),
      'utf8'
    )
    await admin.query(migrationSql)
    await admin.query(
      'insert into users (id, name, email, invite_code) values ($1, $2, $3, $4)',
      [userId, 'Sync User', 'sync@test.local', 'SYNC01']
    )

    const scopedUrl = new URL(testDatabaseUrl)
    scopedUrl.searchParams.set('options', `-c search_path=${schema}`)
    process.env.DATABASE_URL = scopedUrl.toString()
    const globalForDb = globalThis as { __dianwoWebDb?: unknown }
    delete globalForDb.__dianwoWebDb
    sync = await import('@/lib/db/mutations/sync')
    mutations = await import('@/lib/db/mutations/app')
  }, 30000)

  afterAll(async () => {
    if (!testDatabaseUrl) {
      return
    }
    const globalForDb = globalThis as {
      __dianwoWebDb?: { $client?: { end?: () => Promise<void> } }
    }
    await globalForDb.__dianwoWebDb?.$client?.end?.()
    delete globalForDb.__dianwoWebDb
    await admin.query(`drop schema if exists "${schema}" cascade`)
    await admin.end()
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl
    }
  }, 30000)

  it('pushes local changes, pulls web changes and propagates tombstones', async () => {
    const collectionUid = randomUUID()
    const contentUid = randomUUID()
    const created = await sync.syncAppData(userId, {
      cursor: 0,
      changes: {
        collections: [
          {
            uid: collectionUid,
            name: 'Local Deck',
            color: '#22c55e',
            fork_mode: 'copy',
            source_collection_id: '',
            created_at: '2026-12-24T00:00:00.000Z',
            updated_at: '2026-12-24T00:00:00.000Z',
            deleted: false,
          },
        ],
        contents: [
          {
            uid: contentUid,
            kind: 'word',
            text: 'patient',
            translation: '病人',
            meta: { senses: [{ upos: 'noun', translation: '病人', phrases: [] }] },
            collection_uids: [collectionUid],
            created_at: '2026-12-24T00:00:01.000Z',
            updated_at: '2026-12-24T00:00:01.000Z',
            deleted: false,
          },
        ],
      },
    })
    expect(created.cursor).toBeGreaterThan(0)
    expect(created.changes.collections.map((item) => item.uid)).toContain(collectionUid)
    expect(created.changes.contents.map((item) => item.uid)).toContain(contentUid)
    expect(created.changes.contents[0].collection_uids).toEqual([collectionUid])

    const noop = await sync.syncAppData(userId, {
      cursor: created.cursor,
      changes: { collections: [], contents: [] },
    })
    expect(noop.cursor).toBe(created.cursor)
    expect(noop.changes.collections).toHaveLength(0)
    expect(noop.changes.contents).toHaveLength(0)

    const cloudCollection = await mutations.createAppCollection(userId, { name: 'Cloud Deck' })
    const cloudContent = await mutations.createAppContent(userId, {
      kind: 'phrase',
      text: 'look up',
      translation: '查阅',
      examples: [{ sentence: 'Look up the word.', translation: '查阅这个词。' }],
      collection_ids: [cloudCollection.id],
    })
    const pulled = await sync.syncAppData(userId, {
      cursor: created.cursor,
      changes: { collections: [], contents: [] },
    })
    expect(pulled.cursor).toBeGreaterThan(created.cursor)
    expect(pulled.changes.collections.some((item) => item.name === 'Cloud Deck')).toBe(true)
    const pulledPhrase = pulled.changes.contents.find((item) => item.text === 'look up')
    expect(pulledPhrase).toBeTruthy()
    expect(pulledPhrase?.uid).not.toBe(cloudContent.id)
    expect(pulledPhrase?.collection_uids).toHaveLength(1)

    await mutations.deleteAppContent(userId, cloudContent.id)
    const tombstoned = await sync.syncAppData(userId, {
      cursor: pulled.cursor,
      changes: { collections: [], contents: [] },
    })
    const deleted = tombstoned.changes.contents.find((item) => item.uid === pulledPhrase?.uid)
    expect(deleted?.deleted).toBe(true)

    const older = await sync.syncAppData(userId, {
      cursor: tombstoned.cursor,
      changes: {
        collections: [],
        contents: [
          {
            uid: contentUid,
            kind: 'word',
            text: 'patient-old',
            translation: '旧',
            meta: {},
            collection_uids: [collectionUid],
            created_at: '2026-12-24T00:00:00.000Z',
            updated_at: '2026-12-24T00:00:00.000Z',
            deleted: false,
          },
        ],
      },
    })
    expect(older.cursor).toBe(tombstoned.cursor)
    const snapshot = await sync.syncAppData(userId, {
      cursor: 0,
      changes: { collections: [], contents: [] },
    })
    const kept = snapshot.changes.contents.find((item) => item.uid === contentUid)
    expect(kept?.text).toBe('patient')
  })

  it('pulls reference collection metadata and source contents on a new device', async () => {
    const sourceCollectionId = `dcol_${randomUUID().replace(/-/g, '').slice(0, 12)}`
    const sourceContentId = `dct_${randomUUID().replace(/-/g, '').slice(0, 12)}`
    const sourceContentUid = randomUUID()
    const forkUid = randomUUID()
    await admin.query(
      `insert into app_collections (id, uid, name, color, visibility, fork_mode)
       values ($1, $2, $3, $4, 'public', 'copy')`,
      [sourceCollectionId, randomUUID(), 'Public Deck', '#22c55e']
    )
    await admin.query(
      `insert into app_contents (id, uid, visibility, kind, text, lemma, text_hash, meta)
       values ($1, $2, 'public', 'word', 'apple', 'apple', 'apple-hash', '{"senses":[]}'::jsonb)`,
      [sourceContentId, sourceContentUid]
    )
    await admin.query(
      `insert into app_collection_contents (collection_id, content_id, text_hash)
       values ($1, $2, 'apple-hash')`,
      [sourceCollectionId, sourceContentId]
    )

    const pushed = await sync.syncAppData(userId, {
      cursor: 0,
      changes: {
        collections: [
          {
            uid: forkUid,
            name: 'Public Deck',
            color: '#22c55e',
            fork_mode: 'reference',
            source_collection_id: sourceCollectionId,
            created_at: '2026-12-24T00:00:00.000Z',
            updated_at: '2026-12-24T00:00:00.000Z',
            deleted: false,
          },
        ],
        contents: [],
      },
    })
    expect(pushed.changes.collections.find((item) => item.uid === forkUid)).toMatchObject({
      fork_mode: 'reference',
      source_collection_id: sourceCollectionId,
    })

    const pulled = await sync.syncAppData(userId, {
      cursor: 0,
      changes: { collections: [], contents: [] },
    })
    expect(pulled.changes.collections.find((item) => item.uid === forkUid)).toMatchObject({
      fork_mode: 'reference',
      source_collection_id: sourceCollectionId,
    })
    const reference = pulled.references.find(
      (item) => item.collection_id === sourceCollectionId
    )
    expect(reference?.contents.some((item) => item.uid === sourceContentUid)).toBe(true)
  })

  it('allows syncing a reference to a user-owned private collection', async () => {
    const sourceCollection = await mutations.createAppCollection(userId, {
      name: 'My Private Source',
    })
    await mutations.updateAppCollection(userId, sourceCollection.id, { visibility: 'private' })
    await mutations.createAppContent(userId, {
      kind: 'word',
      text: 'ownedword',
      translation: '自己的词',
      collection_ids: [sourceCollection.id],
    })
    const forkUid = randomUUID()
    const now = new Date().toISOString()

    const pushed = await sync.syncAppData(userId, {
      cursor: 0,
      changes: {
        collections: [
          {
            uid: forkUid,
            name: 'My Private Source',
            color: '#22c55e',
            fork_mode: 'reference',
            source_collection_id: sourceCollection.id,
            created_at: now,
            updated_at: now,
            deleted: false,
          },
        ],
        contents: [],
      },
    })
    expect(pushed.changes.collections.find((item) => item.uid === forkUid)).toMatchObject({
      fork_mode: 'reference',
      source_collection_id: sourceCollection.id,
    })

    const pulled = await sync.syncAppData(userId, {
      cursor: 0,
      changes: { collections: [], contents: [] },
    })
    const reference = pulled.references.find(
      (item) => item.collection_id === sourceCollection.id
    )
    expect(reference?.contents.some((item) => item.text === 'ownedword')).toBe(true)
  })

  it('downgrades a reference without an accessible source to an owned copy', async () => {
    const forkUid = randomUUID()
    const contentUid = randomUUID()
    const now = new Date().toISOString()
    const pushed = await sync.syncAppData(userId, {
      cursor: 0,
      changes: {
        collections: [
          {
            uid: forkUid,
            name: 'Missing Source Deck',
            color: '#0ea5e9',
            fork_mode: 'reference',
            source_collection_id: 'dcol_missing_source',
            created_at: now,
            updated_at: now,
            deleted: false,
          },
        ],
        contents: [],
      },
    })
    expect(pushed.changes.collections.find((item) => item.uid === forkUid)).toMatchObject({
      fork_mode: 'copy',
      source_collection_id: '',
    })

    const contentPushed = await sync.syncAppData(userId, {
      cursor: pushed.cursor,
      changes: {
        collections: [],
        contents: [
          {
            uid: contentUid,
            kind: 'word',
            text: 'fallbackword',
            translation: '降级同步',
            meta: { senses: [] },
            collection_uids: [forkUid],
            created_at: now,
            updated_at: now,
            deleted: false,
          },
        ],
      },
    })
    expect(contentPushed.cursor).toBeGreaterThan(pushed.cursor)
    const pulled = await sync.syncAppData(userId, {
      cursor: 0,
      changes: { collections: [], contents: [] },
    })
    expect(pulled.changes.contents.find((item) => item.uid === contentUid)).toMatchObject({
      text: 'fallbackword',
      collection_uids: [forkUid],
    })
  })
})
