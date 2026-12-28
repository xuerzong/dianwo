import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip

const readCount = async (client: Client, table: string, where: string): Promise<number> => {
  const result = await client.query<{ count: number }>(
    `select count(*)::int as count from ${table} where ${where}`
  )
  return result.rows[0]?.count ?? 0
}

describeWithDatabase('reference collection copy-on-write', () => {
  const schema = `test_ref_${randomUUID().replace(/-/g, '').slice(0, 12)}`
  const ownerId = `u_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const readerId = `u_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const originalDatabaseUrl = process.env.DATABASE_URL
  let admin: Client
  let mutations: typeof import('@/lib/db/mutations/app')
  let queries: typeof import('@/lib/db/queries/app')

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
      `insert into users (id, name, email, invite_code) values ($1, $2, $3, $4), ($5, $6, $7, $8)`,
      [
        ownerId,
        'Owner',
        'owner@test.local',
        'OWNER1',
        readerId,
        'Reader',
        'reader@test.local',
        'READER1',
      ]
    )

    const scopedUrl = new URL(testDatabaseUrl)
    scopedUrl.searchParams.set('options', `-c search_path=${schema}`)
    process.env.DATABASE_URL = scopedUrl.toString()
    const globalForDb = globalThis as { __dianwoWebDb?: unknown }
    delete globalForDb.__dianwoWebDb
    mutations = await import('@/lib/db/mutations/app')
    queries = await import('@/lib/db/queries/app')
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

  it('inherits source contents without copying rows and edits by cloning only one item', async () => {
    const sourceCollection = await mutations.createAppCollection(ownerId, { name: '共享词本' })
    const apple = await mutations.createAppContent(ownerId, {
      kind: 'word',
      text: 'apple',
      translation: '苹果',
      senses: [{ upos: 'noun', translation: '苹果' }],
      collection_ids: [sourceCollection.id],
    })
    const banana = await mutations.createAppContent(ownerId, {
      kind: 'word',
      text: 'banana',
      translation: '香蕉',
      senses: [{ upos: 'noun', translation: '香蕉' }],
      collection_ids: [sourceCollection.id],
    })
    await mutations.createAppCollectionShare(ownerId, sourceCollection.id)

    const reference = await mutations.forkPublicAppCollection(readerId, sourceCollection.id)
    expect(reference.id).not.toBe(sourceCollection.id)
    expect(reference.forked_from_collection_id).toBe(sourceCollection.id)
    expect(reference.role).toBe('owner')
    expect(reference.editable).toBe(true)
    expect(reference.word_count).toBe(2)

    expect(await readCount(admin, 'app_contents', `owner_id = '${readerId}'`)).toBe(0)
    expect(
      await readCount(admin, 'app_collection_contents', `collection_id = '${reference.id}'`)
    ).toBe(0)
    expect(await readCount(admin, 'app_user_contents', `user_id = '${readerId}'`)).toBe(0)

    const inherited = await queries.queryAppContents(readerId, {
      collection_id: reference.id,
      scope: 'all',
      limit: 20,
      offset: 0,
    })
    expect(inherited.map((item) => item.id).sort()).toEqual([apple.id, banana.id].sort())
    expect(inherited.every((item) => item.editable)).toBe(true)

    await mutations.recordAppContentPractice(readerId, apple.id, { accuracy: 0.8 })
    expect(
      await readCount(
        admin,
        'app_user_contents',
        `user_id = '${readerId}' and content_id = '${apple.id}'`
      )
    ).toBe(1)

    const edited = await mutations.updateAppContent(readerId, apple.id, {
      translation: '苹果（我的版本）',
      collection_ids: [sourceCollection.id, reference.id],
    })
    expect(edited.id).not.toBe(apple.id)
    expect(edited.translation).toBe('苹果（我的版本）')
    expect(await readCount(admin, 'app_contents', `owner_id = '${readerId}'`)).toBe(1)
    expect(
      await readCount(
        admin,
        'app_collection_content_overrides',
        `collection_id = '${reference.id}'`
      )
    ).toBe(1)
    expect(
      await readCount(
        admin,
        'app_user_contents',
        `user_id = '${readerId}' and content_id = '${edited.id}'`
      )
    ).toBe(1)
    expect(
      await readCount(
        admin,
        'app_user_contents',
        `user_id = '${readerId}' and content_id = '${apple.id}'`
      )
    ).toBe(0)

    const sourceRow = await admin.query<{ translation: string }>(
      'select translation from app_contents where id = $1',
      [apple.id]
    )
    expect(sourceRow.rows[0]?.translation).toBe('苹果')

    const afterEdit = await queries.queryAppContents(readerId, {
      collection_id: reference.id,
      scope: 'all',
      limit: 20,
      offset: 0,
    })
    expect(afterEdit.map((item) => item.id).sort()).toEqual([edited.id, banana.id].sort())

    await mutations.deleteAppContent(readerId, banana.id)
    expect(await readCount(admin, 'app_contents', `id = '${banana.id}'`)).toBe(1)
    const hiddenOverride = await admin.query<{ content_id: string | null }>(
      `select content_id from app_collection_content_overrides where collection_id = $1 and source_content_id = $2`,
      [reference.id, banana.id]
    )
    expect(hiddenOverride.rows[0]?.content_id).toBeNull()

    const liveItem = await mutations.createAppContent(ownerId, {
      kind: 'phrase',
      text: 'ice cream',
      translation: '冰淇淋',
      collection_ids: [sourceCollection.id],
    })
    const afterSourceAdd = await queries.queryAppContents(readerId, {
      collection_id: reference.id,
      scope: 'all',
      limit: 20,
      offset: 0,
    })
    expect(afterSourceAdd.map((item) => item.id).sort()).toEqual([edited.id, liveItem.id].sort())

    await mutations.deleteAppCollection(readerId, reference.id)
    expect(await readCount(admin, 'app_collections', `id = '${reference.id}'`)).toBe(0)
    expect(
      await readCount(
        admin,
        'app_collection_content_overrides',
        `collection_id = '${reference.id}'`
      )
    ).toBe(0)
    expect(await readCount(admin, 'app_contents', `owner_id = '${readerId}'`)).toBe(0)
    expect(await readCount(admin, 'app_contents', `owner_id = '${ownerId}'`)).toBe(3)
  }, 30000)

  it('only returns publicly visible collection tags for community contents', async () => {
    const sourceCollection = await mutations.createAppCollection(ownerId, {
      name: '公开标签来源',
    })
    await mutations.createAppContent(ownerId, {
      kind: 'word',
      text: 'taggedword',
      translation: '标签词',
      collection_ids: [sourceCollection.id],
    })
    await mutations.createAppCollectionShare(ownerId, sourceCollection.id)
    const reference = await mutations.forkPublicAppCollection(readerId, sourceCollection.id)

    const result = await queries.queryCommunityContents(readerId, {
      collection_id: sourceCollection.id,
      limit: 20,
      offset: 0,
    })
    expect(result.items).toHaveLength(1)
    expect(result.items[0]?.collections.map((item) => item.id)).toEqual([
      sourceCollection.id,
    ])
    expect(result.items[0]?.collections.some((item) => item.id === reference.id)).toBe(
      false
    )
  }, 30000)
})
