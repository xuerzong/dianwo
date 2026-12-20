export type CommunityContentKind = 'word' | 'phrase' | 'sentence'

export interface CommunityCollection {
  id: string
  name: string
  color: string
  owner_id: string
  visibility: 'private' | 'public'
  role: 'owner' | 'member' | 'public'
  editable: boolean
  sentence_count: number
  word_count: number
  created_at: string
  updated_at: string
}

export interface CommunityContentCollection {
  id: string
  name: string
  color: string
}

export interface CommunityContentExample {
  sentence: string
  translation: string | null
}

export interface CommunityContentPhrase {
  phrase: string
  translation: string
  examples: CommunityContentExample[]
}

export interface CommunityContentSense {
  upos: string
  translation: string
  phrases: CommunityContentPhrase[]
}

export interface CommunityContentInflection {
  label: string
  form: string
}

export interface CommunityContentCollocation {
  phrase: string
  meaning: string | null
  example: string | null
  example_translation: string | null
  examples: CommunityContentExample[]
}

export interface CommunityContentChunk {
  index: number
  text: string
  translation: string | null
  role: string
  role_label: string
  start_char: number | null
  end_char: number | null
}

export interface CommunityContentUnit {
  index: number
  text: string
  kind: 'chunk' | 'cumulative' | 'full'
  sentence_index: number
  chunk_indexes: number[]
}

export interface CommunityContentMeta {
  language: string | null
  phonetic: string | null
  upos: string[] | null
  senses: CommunityContentSense[]
  generated_at: string | null
  inflections: CommunityContentInflection[]
  collocations: CommunityContentCollocation[]
  examples: CommunityContentExample[]
  chunks: CommunityContentChunk[]
  units: CommunityContentUnit[]
}

export interface CommunityContent {
  id: string
  owner_id: string | null
  visibility: 'private' | 'public'
  editable: boolean
  kind: CommunityContentKind
  collections: CommunityContentCollection[]
  text: string
  lemma: string | null
  text_hash: string
  translation: string | null
  practice_count: number
  last_practiced_at: string | null
  best_accuracy: number | null
  meta: CommunityContentMeta
  created_at: string
  updated_at: string
}
