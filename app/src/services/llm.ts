import { invoke } from '@tauri-apps/api/core'
import { isRemoteMode, remoteRequest } from '@/api/remote'
import type {
  SentenceLLMConfig,
  SentenceTranslation,
  WordCollocation,
  WordDetails,
  WordExample,
  WordGenerateOptions,
  WordInflection,
  WordKind,
} from '@/types'

interface LlmHttpResponse {
  status: number
  body: string
}

const DEFAULT_OPTIONS: WordGenerateOptions = {
  phonetic: true,
  meaning: true,
  inflections: true,
  collocations: true,
  collocation_examples: true,
  collocation_limit: 5,
  examples_per_collocation: 1,
  examples: true,
  example_limit: 3,
  overwrite_examples: false,
}

const endpoint = (baseUrl: string): string => {
  const base = baseUrl.trim().replace(/\/+$/, '')
  if (base.endsWith('/chat/completions')) {
    return base
  }
  return `${base}/chat/completions`
}

const stripFence = (content: string): string => {
  const cleaned = content.trim()
  return cleaned
    .replace(/^```[a-zA-Z0-9]*\s*/, '')
    .replace(/\s*```$/, '')
    .trim()
}

const parseModelJson = (
  content: string,
  invalidJsonMessage: string,
  invalidFormatMessage: string
): Record<string, unknown> => {
  const cleaned = stripFence(content)
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end <= start) {
    throw new Error(invalidJsonMessage)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    throw new Error(invalidJsonMessage)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(invalidFormatMessage)
  }
  return parsed as Record<string, unknown>
}

const readResponseContent = (body: string): string => {
  let data: unknown
  try {
    data = JSON.parse(body)
  } catch {
    throw new Error('大模型返回格式不正确。')
  }
  const choices = (data as { choices?: unknown } | null)?.choices
  const choice = Array.isArray(choices) ? choices[0] : null
  const message = (choice as { message?: unknown } | null)?.message
  const content = (message as { content?: unknown } | null)?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('大模型没有返回翻译内容。')
  }
  return content
}

const chatCompletion = async (
  config: SentenceLLMConfig,
  body: Record<string, unknown>,
  timeoutSecs: number
): Promise<string> => {
  let response: LlmHttpResponse
  try {
    response = await invoke<LlmHttpResponse>('llm_chat_completion', {
      request: {
        url: endpoint(config.base_url),
        apiKey: config.api_key,
        body,
        timeoutSecs,
      },
    })
  } catch (error) {
    const message =
      typeof error === 'string'
        ? error
        : error instanceof Error
          ? error.message
          : '无法连接大模型接口。'
    throw new Error(message)
  }
  if (response.status < 200 || response.status >= 300) {
    const detail = response.body.slice(0, 300).trim()
    const suffix = detail ? `：${detail}` : ''
    throw new Error(`大模型接口返回 HTTP ${response.status}${suffix}`)
  }
  return readResponseContent(response.body)
}

const translationSystemPrompt = (chunkCount: number): string => {
  return (
    '你是英语教学应用里的翻译引擎。请把用户给出的英文句子和每个片段翻译成自然、准确的简体中文。' +
    '只返回一个 JSON 对象，格式为 ' +
    '{"translation": "整句中文", "chunks": ["片段1中文", "片段2中文"]}，' +
    `chunks 必须恰好包含 ${chunkCount} 项，顺序与输入一致。` +
    '每个片段只翻译该片段本身，不要重复整句，也不要包含其他片段的内容；整句翻译单独给出。' +
    '不要输出任何额外说明或 Markdown 代码块。'
  )
}

const parseTranslation = (content: string, chunkCount: number): SentenceTranslation => {
  const raw = parseModelJson(content, '大模型返回的内容不是有效的 JSON。', '大模型返回格式不正确。')
  const translation = raw.translation
  if (typeof translation !== 'string' || !translation.trim()) {
    throw new Error('大模型没有返回整句翻译。')
  }
  const chunks = raw.chunks
  if (!Array.isArray(chunks)) {
    throw new Error('大模型没有返回片段翻译。')
  }
  const chunkTranslations = Array.from({ length: chunkCount }, (_, index) => {
    const value = chunks[index]
    return typeof value === 'string' && value.trim() ? value.trim() : null
  })
  return {
    translation: translation.trim(),
    chunk_translations: chunkTranslations,
  }
}

const chineseToEnglishSystemPrompt =
  '你是英语教学应用里的翻译引擎。请把用户给出的中文句子翻译成自然、地道的英文。' +
  '只返回一个 JSON 对象，格式为 {"translation": "英文句子"}，' +
  '不要输出任何额外说明或 Markdown 代码块。'

const parseChineseToEnglish = (content: string): string => {
  const raw = parseModelJson(content, '大模型返回的内容不是有效的 JSON。', '大模型返回格式不正确。')
  const translation = raw.translation
  if (typeof translation !== 'string' || !translation.trim()) {
    throw new Error('大模型没有返回英文句子。')
  }
  return translation.trim()
}

export const translateChineseToEnglish = async (
  text: string,
  config: SentenceLLMConfig | null
): Promise<string> => {
  if (isRemoteMode()) {
    const result = await remoteRequest<{ translation: string }>(
      '/app/llm/translate-chinese-to-english',
      {
        method: 'POST',
        body: { text },
      }
    )
    return result.translation
  }
  if (!config) {
    throw new Error('尚未配置大模型。')
  }
  const body = {
    model: config.model,
    messages: [
      { role: 'system', content: chineseToEnglishSystemPrompt },
      { role: 'user', content: JSON.stringify({ sentence: text }) },
    ],
    temperature: 0,
    thinking: { type: 'disabled' },
  }
  const content = await chatCompletion(config, body, 30)
  return parseChineseToEnglish(content)
}

export const translateSentence = async (
  text: string,
  chunks: string[],
  config: SentenceLLMConfig | null
): Promise<SentenceTranslation> => {
  if (isRemoteMode()) {
    return remoteRequest<SentenceTranslation>('/app/llm/translate-sentence', {
      method: 'POST',
      body: { text, chunks },
    })
  }
  if (!config) {
    throw new Error('尚未配置大模型。')
  }
  const body = {
    model: config.model,
    messages: [
      { role: 'system', content: translationSystemPrompt(chunks.length) },
      {
        role: 'user',
        content: JSON.stringify({ sentence: text, chunks }),
      },
    ],
    temperature: 0,
    thinking: { type: 'disabled' },
  }
  const content = await chatCompletion(config, body, 30)
  return parseTranslation(content, chunks.length)
}

const phraseSystemPrompt = (options: WordGenerateOptions): string => {
  const exampleInstruction = options.examples
    ? `examples 给出最多 ${options.example_limit} 个自然、实用的例句，` +
      '例句必须完整包含该短语，翻译简洁准确。'
    : 'examples 返回空数组。'
  const meaningInstruction = options.meaning ? '' : 'meaning 返回空字符串。'
  return (
    '你是英语学习应用里的例句助手。请为给定英文短语生成学习资料，只返回一个 JSON 对象，' +
    '不要输出 Markdown 代码块或额外说明。格式：' +
    '{"meaning": "简体中文释义", ' +
    '"examples": [{"sentence": "英文例句", "translation": "例句中文"}]}。' +
    meaningInstruction +
    exampleInstruction
  )
}

const wordSystemPrompt = (options: WordGenerateOptions): string => {
  const phoneticInstruction = options.phonetic
    ? 'phonetic 使用 IPA 音标。'
    : 'phonetic 返回空字符串。'
  const inflectionInstruction = options.inflections
    ? 'inflections 只包含该词适用的形式：复数、第三人称单数、过去式、过去分词、现在分词、' +
      '比较级、最高级；没有就返回空数组。'
    : 'inflections 返回空数组。'

  let collocationInstruction: string
  if (options.collocations) {
    const exampleInstruction = options.collocation_examples
      ? `每个搭配给出最多 ${options.examples_per_collocation} 个例句，` +
        '放在 examples 数组里，每项包含 sentence 和 translation。'
      : '每个搭配的 examples 返回空数组。'
    collocationInstruction =
      `collocations 给出最多 ${options.collocation_limit} 个最常用搭配，每个都带中文。` +
      exampleInstruction
  } else {
    collocationInstruction = 'collocations 返回空数组。'
  }

  return (
    '你是英语学习应用里的词典助手。请为给定英文单词生成学习资料，只返回一个 JSON 对象，' +
    '不要输出 Markdown 代码块或额外说明。格式：' +
    '{"phonetic": "IPA 音标", "meaning": "简体中文释义", ' +
    '"inflections": [{"label": "过去式", "form": "..."}], ' +
    '"collocations": [{"phrase": "常用搭配", "meaning": "中文", ' +
    '"examples": [{"sentence": "英文例句", "translation": "例句中文"}]}]}。' +
    phoneticInstruction +
    inflectionInstruction +
    collocationInstruction +
    '释义要简洁自然，适合中文学习者。'
  )
}

const textValue = (value: unknown, limit = 500): string | null => {
  if (typeof value !== 'string') {
    return null
  }
  const cleaned = value.trim()
  return cleaned ? cleaned.slice(0, limit) : null
}

const parseWordDetails = (content: string, options: WordGenerateOptions): WordDetails => {
  const raw = parseModelJson(content, '大模型返回的内容不是有效的 JSON。', '大模型返回格式不正确。')

  const inflections: WordInflection[] = []
  const rawInflections =
    options.inflections && Array.isArray(raw.inflections) ? raw.inflections : []
  for (const item of rawInflections) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue
    }
    const record = item as Record<string, unknown>
    const label = textValue(record.label, 40)
    const form = textValue(record.form, 100)
    if (label && form) {
      inflections.push({ label, form })
    }
    if (inflections.length >= 12) {
      break
    }
  }

  const collocations: WordCollocation[] = []
  const seenPhrases = new Set<string>()
  const rawCollocations =
    options.collocations && Array.isArray(raw.collocations) ? raw.collocations : []
  for (const item of rawCollocations) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue
    }
    const record = item as Record<string, unknown>
    const phrase = textValue(record.phrase, 120)
    if (!phrase || seenPhrases.has(phrase.toLowerCase())) {
      continue
    }
    seenPhrases.add(phrase.toLowerCase())

    const examples: WordExample[] = []
    if (options.collocation_examples) {
      const rawExamples = Array.isArray(record.examples) ? record.examples : []
      for (const example of rawExamples) {
        if (!example || typeof example !== 'object' || Array.isArray(example)) {
          continue
        }
        const exampleRecord = example as Record<string, unknown>
        const sentence = textValue(exampleRecord.sentence, 300)
        if (!sentence) {
          continue
        }
        examples.push({
          sentence,
          translation: textValue(exampleRecord.translation, 300),
        })
        if (examples.length >= options.examples_per_collocation) {
          break
        }
      }
      if (examples.length === 0) {
        const legacySentence = textValue(record.example, 300)
        if (legacySentence) {
          examples.push({
            sentence: legacySentence,
            translation: textValue(record.example_translation, 300),
          })
        }
      }
    }

    const first = examples[0]
    collocations.push({
      phrase,
      meaning: textValue(record.meaning),
      example: first?.sentence ?? null,
      example_translation: first?.translation ?? null,
      examples,
    })
    if (collocations.length >= options.collocation_limit) {
      break
    }
  }

  return {
    phonetic: options.phonetic ? textValue(raw.phonetic, 100) : null,
    meaning: options.meaning ? textValue(raw.meaning, 1000) : null,
    inflections,
    collocations,
    examples: [],
  }
}

const parsePhraseDetails = (content: string, options: WordGenerateOptions): WordDetails => {
  const raw = parseModelJson(content, '大模型返回的内容不是有效的 JSON。', '大模型返回格式不正确。')

  const examples: WordExample[] = []
  const seen = new Set<string>()
  const rawExamples = options.examples && Array.isArray(raw.examples) ? raw.examples : []
  for (const item of rawExamples) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue
    }
    const record = item as Record<string, unknown>
    const sentence = textValue(record.sentence, 300)
    if (!sentence || seen.has(sentence.toLowerCase())) {
      continue
    }
    seen.add(sentence.toLowerCase())
    examples.push({
      sentence,
      translation: textValue(record.translation, 300),
    })
    if (examples.length >= options.example_limit) {
      break
    }
  }

  return {
    phonetic: null,
    meaning: options.meaning ? textValue(raw.meaning, 1000) : null,
    inflections: [],
    collocations: [],
    examples,
  }
}

const requestWordContent = async (
  word: string,
  systemPrompt: string,
  config: SentenceLLMConfig
): Promise<string> => {
  const body = {
    model: config.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: JSON.stringify({ word }) },
    ],
    temperature: 0.2,
    thinking: { type: 'disabled' },
  }
  return chatCompletion(config, body, 60)
}

export const generateWordDetails = async (
  word: string,
  config: SentenceLLMConfig | null,
  kind: WordKind = 'word',
  options?: WordGenerateOptions
): Promise<WordDetails> => {
  const resolved = { ...DEFAULT_OPTIONS, ...(options ?? {}) }
  if (isRemoteMode()) {
    return remoteRequest<WordDetails>('/app/llm/generate-word-details', {
      method: 'POST',
      body: { word, kind, options: resolved },
    })
  }
  if (!config) {
    throw new Error('尚未配置大模型。')
  }
  const systemPrompt = kind === 'phrase' ? phraseSystemPrompt(resolved) : wordSystemPrompt(resolved)
  const content = await requestWordContent(word, systemPrompt, config)
  return kind === 'phrase'
    ? parsePhraseDetails(content, resolved)
    : parseWordDetails(content, resolved)
}
