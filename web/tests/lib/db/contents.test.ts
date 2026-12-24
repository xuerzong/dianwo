import { describe, expect, it } from 'vitest'
import { mapContent, type ContentRow } from '@/lib/db/queries/contents'

const row: ContentRow = {
  id: 'ct-1',
  ownerId: 'user-owner',
  visibility: 'public',
  kind: 'word',
  text: 'apple',
  lemma: 'apple',
  textHash: 'hash',
  translation: '苹果',
  practiceCount: 0,
  lastPracticedAt: null,
  bestAccuracy: null,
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
  cardState: null,
  cardDue: null,
  cardReps: null,
  cardLapses: null,
  cardLastReview: null,
  createdAt: new Date('2026-12-24T00:00:00.000Z'),
  updatedAt: new Date('2026-12-24T00:00:00.000Z'),
}

describe('mapContent', () => {
  it('marks owned content as editable', () => {
    const content = mapContent(row, [], 'user-owner')
    expect(content.editable).toBe(true)
  })

  it('marks inherited content editable when the user owns a reference collection containing it', () => {
    const content = mapContent(
      row,
      [{ id: 'col-ref', name: '参考集合', color: '#3d8bff' }],
      'user-reader',
      new Set(['col-ref'])
    )
    expect(content.editable).toBe(true)
  })

  it('does not mark inherited content editable without an owned collection', () => {
    const content = mapContent(
      row,
      [{ id: 'col-public', name: '公开集合', color: '#3d8bff' }],
      'user-reader',
      new Set()
    )
    expect(content.editable).toBe(false)
  })

  it('does not mark content editable for anonymous users', () => {
    const content = mapContent(row, [], null, new Set(['col-ref']))
    expect(content.editable).toBe(false)
  })
})
