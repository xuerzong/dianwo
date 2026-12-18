import type {
  Chunk,
  Content,
  ContentReview,
  Unit,
  WordCollocation,
  WordExample,
  WordInflection,
} from '@/types'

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

export interface ParsedContent extends Omit<Content, 'meta' | 'reviews'> {
  meta: ParsedContentMeta
  reviews: ContentReview[]
}

export const parseContent = (content: Content): ParsedContent => {
  return {
    ...content,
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
    reviews: content.reviews ?? [],
  }
}
