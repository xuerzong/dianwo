import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CollectionRequestError,
  createCollection,
  deleteCollection,
  joinCollection,
  joinPublicCollection,
  resetCollectionShare,
  shareCollection,
  unshareCollection,
  updateCollection,
} from '@/services/collections'

afterEach(() => {
  vi.unstubAllGlobals()
})

const collection = {
  id: 'col-1',
  name: '词本',
  color: '#3d8bff',
  owner_id: 'user-1',
  visibility: 'public',
  role: 'owner',
  editable: true,
  sentence_count: 0,
  word_count: 0,
  add_count: 0,
  forked_from_collection_id: null,
  forked_from_owner_id: null,
  forked_from_owner_name: null,
  share_id: null,
  created_at: '2026-12-21T00:00:00.000Z',
  updated_at: '2026-12-21T00:00:00.000Z',
}

const envelope = (data: unknown, status = 200, code = 0, message = 'ok') => {
  return new Response(JSON.stringify({ code, message, data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('collections client service', () => {
  it('creates a collection from the API envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => envelope(collection))
    )
    await expect(createCollection({ name: '词本' })).resolves.toMatchObject({ id: 'col-1' })
  })

  it('joins by forking a public collection', async () => {
    const fetchMock = vi.fn(async () => envelope({ ...collection, id: 'fork-1' }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(joinCollection('col-1')).resolves.toMatchObject({ id: 'fork-1' })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/collections/col-1/fork',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('creates a share link', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => envelope({ ...collection, share_id: 'Ab12Cd34' }))
    )
    await expect(shareCollection('col-1')).resolves.toMatchObject({ share_id: 'Ab12Cd34' })
  })

  it('resets a share link', async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ ...collection, share_id: 'Zy98Xw76Vu54Ts32' })
    )
    vi.stubGlobal('fetch', fetchMock)
    await expect(resetCollectionShare('col-1')).resolves.toMatchObject({
      share_id: 'Zy98Xw76Vu54Ts32',
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/collections/col-1/share',
      expect.objectContaining({ method: 'PUT' })
    )
  })

  it('closes collection sharing', async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ ...collection, share_id: 'Ab12Cd34', visibility: 'private' })
    )
    vi.stubGlobal('fetch', fetchMock)
    await expect(unshareCollection('col-1')).resolves.toMatchObject({
      share_id: 'Ab12Cd34',
      visibility: 'private',
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/collections/col-1/share',
      expect.objectContaining({ method: 'DELETE' })
    )
  })

  it('throws CollectionRequestError when the envelope fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => envelope(undefined, 401, -1, '未登录'))
    )
    await expect(createCollection({ name: '词本' })).rejects.toBeInstanceOf(CollectionRequestError)
  })

  it('deletes a collection when the envelope succeeds', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => envelope(null))
    )
    await expect(deleteCollection('col-1')).resolves.toBeUndefined()
  })

  it('covers remaining collection client branches', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        envelope({
          id: 'col-1',
          name: '词本',
          color: '#3d8bff',
          owner_id: 'user-1',
          visibility: 'public',
          role: 'owner',
          editable: true,
          sentence_count: 0,
          word_count: 0,
          add_count: 0,
          forked_from_collection_id: null,
          forked_from_owner_id: null,
          forked_from_owner_name: null,
          share_id: null,
          created_at: '2026-12-21T00:00:00.000Z',
          updated_at: '2026-12-21T00:00:00.000Z',
        })
      )
    )
    await expect(updateCollection('col-1', { name: '词本' })).resolves.toMatchObject({ id: 'col-1' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => envelope({ collection_id: 'col-1', joined: true, already_joined: false }))
    )
    await expect(joinPublicCollection('col-1')).resolves.toMatchObject({ joined: true })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => envelope(null, 400, -1, '删除失败'))
    )
    await expect(deleteCollection('col-1')).rejects.toThrow('删除失败')
  })
})
