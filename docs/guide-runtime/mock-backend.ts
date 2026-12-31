const todayKey = (): string => {
  const date = new Date()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

const nowIso = (): string => {
  return new Date().toISOString()
}

const demoCollection = {
  id: 5,
  name: '文档演示',
  color: '#3d8bff',
  syncEnabled: false,
  sentenceCount: 1,
  wordCount: 2,
  createdAt: nowIso(),
  updatedAt: nowIso(),
}

const existingCollection = {
  id: 2,
  name: '已有集合',
  color: '#22c55e',
  syncEnabled: true,
  sentenceCount: 0,
  wordCount: 0,
  createdAt: nowIso(),
  updatedAt: nowIso(),
}

const sentenceChunks = [
  {
    index: 0,
    text: 'I like',
    translation: '我喜欢',
    role: 'main',
    roleLabel: '主干',
    startChar: 0,
    endChar: 6,
  },
  {
    index: 1,
    text: 'to eat apples',
    translation: '吃苹果',
    role: 'complement',
    roleLabel: '补语',
    startChar: 7,
    endChar: 20,
  },
  {
    index: 2,
    text: 'every morning',
    translation: '每天早上',
    role: 'adverbial',
    roleLabel: '状语',
    startChar: 21,
    endChar: 34,
  },
]

const sentenceUnits = [
  { index: 0, text: 'I like', kind: 'chunk', sentenceIndex: 0, chunkIndexes: [0] },
  { index: 1, text: 'to eat apples', kind: 'chunk', sentenceIndex: 0, chunkIndexes: [1] },
  { index: 2, text: 'I like to eat apples', kind: 'cumulative', sentenceIndex: 0, chunkIndexes: [0, 1] },
  { index: 3, text: 'every morning', kind: 'chunk', sentenceIndex: 0, chunkIndexes: [2] },
  {
    index: 4,
    text: 'I like to eat apples every morning.',
    kind: 'full',
    sentenceIndex: 0,
    chunkIndexes: [0, 1, 2],
  },
]

const demoContents = [
  {
    id: 11,
    kind: 'sentence',
    collections: [{ id: 5, name: '文档演示', color: '#3d8bff' }],
    text: 'I like to eat apples every morning.',
    lemma: null,
    textHash: 'demo-sentence',
    translation: '我喜欢每天早上吃苹果。',
    practiceCount: 0,
    lastPracticedAt: null,
    bestAccuracy: null,
    meta: {
      chunks: sentenceChunks,
      units: sentenceUnits,
    },
    card: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 12,
    kind: 'word',
    collections: [{ id: 5, name: '文档演示', color: '#3d8bff' }],
    text: 'apple',
    lemma: 'apple',
    textHash: 'demo-apple',
    translation: '苹果',
    practiceCount: 0,
    lastPracticedAt: null,
    bestAccuracy: null,
    meta: {
      phonetic: '/ˈæpəl/',
      inflections: [{ label: '复数', form: 'apples' }],
    },
    card: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 13,
    kind: 'phrase',
    collections: [{ id: 5, name: '文档演示', color: '#3d8bff' }],
    text: 'look forward to',
    lemma: 'look forward to',
    textHash: 'demo-phrase',
    translation: '期待；盼望',
    practiceCount: 0,
    lastPracticedAt: null,
    bestAccuracy: null,
    meta: {},
    card: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
]

const reviewedContents = demoContents.map((content, index) => {
  if (index === 0) {
    return {
      ...content,
      card: {
        state: 'learning',
        due: nowIso(),
        reps: 1,
        lapses: 0,
        lastReview: nowIso(),
      },
    }
  }
  if (index === 1) {
    return {
      ...content,
      card: {
        state: 'review',
        due: nowIso(),
        reps: 2,
        lapses: 0,
        lastReview: nowIso(),
      },
    }
  }
  return content
})

const sceneName = (): string => {
  if (typeof window === 'undefined') {
    return ''
  }
  const runtime = window as Window & { __GUIDE_SCENE__?: string }
  return runtime.__GUIDE_SCENE__ ?? ''
}

const collectionsForScene = () => {
  const scene = sceneName()
  if (scene === 'home-local') {
    return []
  }
  if (scene === 'collections-created') {
    return [demoCollection]
  }
  return [demoCollection, existingCollection]
}

const contentsForScene = () => {
  const scene = sceneName()
  if (scene === 'collection-empty') {
    return []
  }
  if (scene === 'collection-after-review') {
    return reviewedContents
  }
  return demoContents
}

const queueForScene = () => {
  const scene = sceneName()
  if (scene === 'spell-start' || scene === 'spell-typed') {
    return [demoContents[1], demoContents[2]]
  }
  if (scene === 'spell-phrase') {
    return [demoContents[2]]
  }
  if (scene === 'review-word-front') {
    return [demoContents[1], demoContents[0], demoContents[2]]
  }
  return demoContents
}

const modelsStatus = {
  dataDir: '/demo',
  modelDir: '/demo/models',
  spacy: {
    available: true,
    loaded: true,
    language: 'en',
    modelDir: '/demo/models/spacy',
  },
  kokoro: {
    available: true,
    loaded: true,
    modelPath: '/demo/models/kokoro',
    voicesPath: '/demo/models/voices',
    modelSize: 1,
    voicesSize: 1,
    precision: 'fp16',
    voices: ['af_heart'],
    defaultVoice: 'af_heart',
    defaultSpeed: 1,
  },
}

const findContent = (id: number) => {
  return contentsForScene().find((item) => item.id === id) ?? demoContents.find((item) => item.id === id) ?? demoContents[0]
}

export const handleGuideCommand = (command: string, args: Record<string, unknown>): unknown => {
  if (command === 'backend_info') {
    return {
      dataDir: '/demo',
      modelDir: '/demo/models',
      logPath: '/demo/dianwo.log',
      mode: 'demo',
      error: null,
    }
  }
  if (command === 'health') {
    return {
      status: 'ok',
      version: '2026.12.30',
      backend: 'demo',
      spacyAvailable: true,
      spacyLoaded: true,
      ttsAvailable: true,
      ttsLoaded: true,
    }
  }
  if (command === 'models_status') {
    return modelsStatus
  }
  if (command === 'download_status') {
    return {
      status: 'idle',
      kind: null,
      stage: '',
      downloaded: 0,
      total: null,
      percent: null,
      error: null,
      startedAt: null,
      finishedAt: null,
    }
  }
  if (command === 'voices') {
    return {
      voices: ['af_heart'],
      defaultVoice: 'af_heart',
      defaultSpeed: 1,
    }
  }
  if (command === 'mcp_config') {
    return {
      command: 'dianwo-mcp',
      args: [],
    }
  }
  if (command === 'dashboard_stats') {
    const collections = collectionsForScene()
    const local = sceneName() === 'home-local'
    return {
      words: local ? 0 : 2,
      sentences: local ? 0 : 1,
      collections: collections.length,
      dueWords: 0,
      dueSentences: 0,
      newWords: local ? 0 : 2,
      newSentences: 0,
      reviewsToday: local ? 0 : 2,
      activity: local ? [] : [{ date: todayKey(), count: 2 }],
    }
  }
  if (command === 'activity_for_year') {
    return [{ date: todayKey(), count: 2 }]
  }
  if (command === 'list_collections') {
    return collectionsForScene()
  }
  if (command === 'get_collection') {
    const id = Number(args.collectionId)
    return collectionsForScene().find((item) => item.id === id) ?? demoCollection
  }
  if (command === 'list_contents') {
    const collectionId = args.collectionId == null ? null : Number(args.collectionId)
    const contents = contentsForScene()
    if (collectionId == null) {
      return contents
    }
    return contents.filter((item) => item.collections.some((collection) => collection.id === collectionId))
  }
  if (command === 'get_content') {
    return findContent(Number(args.contentId))
  }
  if (command === 'review_queue') {
    return queueForScene()
  }
  if (command === 'review_queue_count') {
    return queueForScene().length
  }
  if (command === 'preview_chunks') {
    return {
      text: typeof args.text === 'string' && args.text.trim() ? args.text : 'I like to eat apples every morning.',
      chunks: sentenceChunks,
      units: sentenceUnits,
      sentenceCount: 1,
    }
  }
  if (command === 'content_stats') {
    const contents = contentsForScene()
    return {
      total: contents.length,
      unadded: contents.filter((item) => item.card == null).length,
      due: 0,
      learning: contents.filter((item) => item.card?.state === 'learning').length,
      review: contents.filter((item) => item.card?.state === 'review').length,
    }
  }
  if (command === 'switch_storage_account' || command === 'set_native_app_theme' || command === 'restart_backend') {
    return null
  }
  if (command === 'export_collection') {
    return { fileName: '文档演示.dpkg' }
  }
  if (command === 'sync_now') {
    const runtime = window as Window & {
      __GUIDE_HOLD_SYNC__?: boolean
      __GUIDE_RELEASE_SYNC__?: () => void
      __GUIDE_PREVIEW__?: { holdSync: boolean; releaseSync?: () => void }
    }
    const preview = runtime.__GUIDE_PREVIEW__
    if (sceneName() === 'syncing') {
      return new Promise((resolve) => {
        const release = () => {
          resolve({
            cursor: 1,
            pushedCollections: 1,
            pushedContents: 3,
            pulledCollections: 0,
            pulledContents: 0,
            logs: [],
          })
        }
        if (preview) {
          preview.releaseSync = release
        }
        runtime.__GUIDE_RELEASE_SYNC__ = release
      })
    }
    return {
      cursor: 1,
      pushedCollections: 1,
      pushedContents: 3,
      pulledCollections: 0,
      pulledContents: 0,
      logs: [],
    }
  }
  if (command === 'create_collection') {
    return demoCollection
  }
  if (command === 'enable_collection_sync') {
    const runtime = window as Window & {
      __GUIDE_HOLD_SYNC__?: boolean
      __GUIDE_PREVIEW__?: { holdSync: boolean }
    }
    runtime.__GUIDE_HOLD_SYNC__ = true
    if (runtime.__GUIDE_PREVIEW__) {
      runtime.__GUIDE_PREVIEW__.holdSync = true
    }
    return { ...demoCollection, syncEnabled: true }
  }
  if (command === 'create_content_review' || command === 'record_content_practice') {
    return findContent(Number(args.contentId))
  }
  if (command === 'open_login_window') {
    return null
  }
  if (command === 'list_system_fonts') {
    return {
      all: [
        { name: 'Inter', aliases: ['Inter'], userInstalled: false },
        { name: 'PingFang SC', aliases: ['PingFang SC'], userInstalled: false },
      ],
    }
  }
  if (command === 'read_system_font') {
    return new ArrayBuffer(0)
  }
  if (command === 'synthesize' || command === 'synthesize_stream') {
    return new ArrayBuffer(0)
  }
  if (command === 'llm_chat_completion') {
    return { status: 503, body: '{}' }
  }
  return null
}
