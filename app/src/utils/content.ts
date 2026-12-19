import type {
  Chunk,
  Content,
  ContentReview,
  Unit,
  WordCollocation,
  WordExample,
  WordInflection,
  WordState,
} from '@/types'

export interface ParsedContentCard {
  state: WordState
  due: string | null
  reps: number
  lapses: number
  last_review: string | null
}

export interface ParsedContentMeta {
  language: string | null
  phonetic: string | null
  upos: string | null
  generated_at: string | null
  inflections: WordInflection[]
  collocations: WordCollocation[]
  examples: WordExample[]
  chunks: Chunk[]
  units: Unit[]
}

export interface ParsedContent extends Omit<Content, 'meta' | 'card' | 'reviews'> {
  meta: ParsedContentMeta
  card: ParsedContentCard
  reviews: ContentReview[]
}

export const parseContent = (content: Content): ParsedContent => {
  return {
    ...content,
    collections: content.collections ?? [],
    meta: {
      language: content.meta.language ?? null,
      phonetic: content.meta.phonetic ?? null,
      upos: content.meta.upos ?? null,
      generated_at: content.meta.generated_at ?? null,
      inflections: content.meta.inflections ?? [],
      collocations: content.meta.collocations ?? [],
      examples: content.meta.examples ?? [],
      chunks: content.meta.chunks ?? [],
      units: content.meta.units ?? [],
    },
    card: content.card
      ? {
          state: content.card.state,
          due: content.card.due,
          reps: content.card.reps,
          lapses: content.card.lapses,
          last_review: content.card.last_review,
        }
      : {
          state: 'unadded',
          due: null,
          reps: 0,
          lapses: 0,
          last_review: null,
        },
    reviews: content.reviews ?? [],
  }
}
