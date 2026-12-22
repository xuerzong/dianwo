import type { Collection, Content } from '@/types'

export type CollectionHeader = Pick<Collection, 'id' | 'name' | 'color'> &
  Partial<Pick<Collection, 'sentence_count' | 'word_count'>>

export interface CollectionDetailState {
  collection?: CollectionHeader
}

export interface ContentDetailState {
  content?: Content
  collection?: CollectionHeader
}
