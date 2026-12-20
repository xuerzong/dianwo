import { APICallError, generateText } from 'ai'
import { deepSeekFlash } from '@/lib/ai/models/deepseek'
import type {
  GenerateWordDetailsOptions,
  TranslateSentenceResponseData,
  GenerateWordDetailsResponseData,
} from '@/lib/schemas/llm'
import type { AppWordExample, AppWordInflection, AppWordSense } from '@/lib/schemas/app'
import { ResponseError } from '@/lib/error/response'

interface ResolvedWordOptions {
  phonetic: boolean
  meaning: boolean
  inflections: boolean
  collocations: boolean
  collocation_examples: boolean
  collocation_limit: number
  examples_per_collocation: number
  examples: boolean
  example_limit: number
  overwrite_examples: boolean
}

const DEFAULT_OPTIONS: ResolvedWordOptions = {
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

const llmBadGateway = (message: string) => new ResponseError(message, 502)

const ensureModelConfigured = () => {
  if (!process.env.DEEPSEEK_API_KEY) {
    throw new ResponseError('服务端未配置大模型接口。', 503)
  }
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
    throw llmBadGateway(invalidJsonMessage)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    throw llmBadGateway(invalidJsonMessage)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw llmBadGateway(invalidFormatMessage)
  }
  return parsed as Record<string, unknown>
}

const chatCompletion = async (
  systemPrompt: string,
  userContent: string,
  temperature: number
): Promise<string> => {
  ensureModelConfigured()
  try {
    const { text } = await generateText({
      model: deepSeekFlash,
      system: systemPrompt,
      prompt: userContent,
      temperature,
      providerOptions: {
        deepseek: {
          thinking: { type: 'disabled' },
        },
      },
    })
    if (!text?.trim()) {
      throw llmBadGateway('大模型没有返回内容。')
    }
    return text
  } catch (error) {
    if (error instanceof ResponseError) {
      throw error
    }
    if (APICallError.isInstance(error)) {
      switch (error.statusCode) {
        case 401:
          throw llmBadGateway('大模型接口鉴权失败，请检查服务端配置。')
        case 402:
          throw llmBadGateway('大模型账户余额不足。')
        case 429:
          throw llmBadGateway('大模型请求过于频繁，请稍后再试。')
        default:
          throw llmBadGateway(error.message || '大模型调用失败，请稍后重试。')
      }
    }
    throw llmBadGateway(error instanceof Error ? error.message : '大模型调用失败，请稍后重试。')
  }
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

const parseTranslation = (content: string, chunkCount: number): TranslateSentenceResponseData => {
  const raw = parseModelJson(content, '大模型返回的内容不是有效的 JSON。', '大模型返回格式不正确。')
  const translation = raw.translation
  if (typeof translation !== 'string' || !translation.trim()) {
    throw llmBadGateway('大模型没有返回整句翻译。')
  }
  const chunks = raw.chunks
  if (!Array.isArray(chunks)) {
    throw llmBadGateway('大模型没有返回片段翻译。')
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
    throw llmBadGateway('大模型没有返回英文句子。')
  }
  return translation.trim()
}

export const translateChineseToEnglish = async (text: string): Promise<string> => {
  const content = await chatCompletion(
    chineseToEnglishSystemPrompt,
    JSON.stringify({ sentence: text }),
    0
  )
  return parseChineseToEnglish(content)
}

export const translateSentence = async (
  text: string,
  chunks: string[]
): Promise<TranslateSentenceResponseData> => {
  const content = await chatCompletion(
    translationSystemPrompt(chunks.length),
    JSON.stringify({ sentence: text, chunks }),
    0
  )
  return parseTranslation(content, chunks.length)
}

const phraseSystemPrompt = (options: ResolvedWordOptions): string => {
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

const wordSystemPrompt = (options: ResolvedWordOptions): string => {
  const phoneticInstruction = options.phonetic
    ? 'phonetic 使用 IPA 音标，并且必须用斜杠包裹，例如 /ˈæpəl/。'
    : 'phonetic 返回空字符串。'
  const inflectionInstruction = options.inflections
    ? 'inflections 只包含该词适用的形式：复数、第三人称单数、过去式、过去分词、现在分词、' +
      '比较级、最高级；没有就返回空数组。'
    : 'inflections 返回空数组。'

  const meaningInstruction = options.meaning
    ? '每个词性都要有独立的中文 translation，不要把不同词性合并在一起。'
    : '每个词性的 translation 仍需填写，但客户端可以选择不使用。'
  let senseInstruction: string
  if (options.collocations) {
    const exampleInstruction = options.collocation_examples
      ? `每个短语给出最多 ${options.examples_per_collocation} 个例句，` +
        '放在 examples 数组里，每项包含 sentence 和 translation。'
      : '每个短语的 examples 返回空数组。'
    senseInstruction =
      `按词性拆分 senses；每个 sense 下给出最多 ${options.collocation_limit} 个最常用短语 phrases，` +
      '每个短语必须包含 phrase 和中文 translation。' +
      exampleInstruction
  } else {
    senseInstruction = '每个 sense 的 phrases 返回空数组。'
  }

  return (
    '你是英语学习应用里的词典助手。请为给定英文单词生成学习资料，只返回一个 JSON 对象，' +
    '不要输出 Markdown 代码块或额外说明。格式：' +
    '{"phonetic": "IPA 音标", ' +
    '"senses": [{"upos": "noun", "translation": "该词性的中文释义", ' +
    '"phrases": [{"phrase": "常用短语", "translation": "短语中文", ' +
    '"examples": [{"sentence": "英文例句", "translation": "例句中文"}]}]}], ' +
    '"inflections": [{"label": "过去式", "form": "..."}]}。' +
    phoneticInstruction +
    meaningInstruction +
    inflectionInstruction +
    senseInstruction +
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

const normalizePhonetic = (value: string | null): string | null => {
  if (!value) {
    return null
  }
  let inner = value.trim()
  if (
    (inner.startsWith('/') && inner.endsWith('/')) ||
    (inner.startsWith('[') && inner.endsWith(']'))
  ) {
    inner = inner.slice(1, -1)
  }
  inner = inner.replace(/^\/+|\/+$/g, '').trim()
  if (!inner) {
    return null
  }
  return `/${inner.slice(0, 98)}/`
}

const parseWordDetails = (
  content: string,
  options: ResolvedWordOptions
): GenerateWordDetailsResponseData => {
  const raw = parseModelJson(content, '大模型返回的内容不是有效的 JSON。', '大模型返回格式不正确。')

  const inflections: AppWordInflection[] = []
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

  const senses: AppWordSense[] = []
  const rawSenses = Array.isArray(raw.senses) ? raw.senses : []
  for (const item of rawSenses) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue
    }
    const record = item as Record<string, unknown>
    const upos = textValue(record.upos, 32) ?? textValue(record.type, 32)
    const translation = textValue(record.translation, 1000)
    if (!upos || !translation) {
      continue
    }
    const phrases: AppWordSense['phrases'] = []
    if (options.collocations) {
      const seenPhrases = new Set<string>()
      const rawPhrases = Array.isArray(record.phrases) ? record.phrases : []
      for (const phraseItem of rawPhrases) {
        if (!phraseItem || typeof phraseItem !== 'object' || Array.isArray(phraseItem)) {
          continue
        }
        const phraseRecord = phraseItem as Record<string, unknown>
        const phrase = textValue(phraseRecord.phrase, 200) ?? textValue(phraseRecord.text, 200)
        if (!phrase || seenPhrases.has(phrase.toLowerCase())) {
          continue
        }
        seenPhrases.add(phrase.toLowerCase())

        const examples: AppWordExample[] = []
        if (options.collocation_examples && Array.isArray(phraseRecord.examples)) {
          for (const example of phraseRecord.examples) {
            if (!example || typeof example !== 'object' || Array.isArray(example)) {
              continue
            }
            const exampleRecord = example as Record<string, unknown>
            const sentence =
              textValue(exampleRecord.sentence, 300) ?? textValue(exampleRecord.text, 300)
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
        }
        phrases.push({
          phrase,
          translation: textValue(phraseRecord.translation, 1000) ?? '',
          examples,
        })
        if (phrases.length >= options.collocation_limit) {
          break
        }
      }
    }
    senses.push({ upos, translation, phrases })
    if (senses.length >= 20) {
      break
    }
  }
  const meaning =
    textValue(raw.meaning, 1000) ??
    (senses.length > 0 ? senses.map((sense) => sense.translation).join('；') : null)

  return {
    phonetic: options.phonetic ? normalizePhonetic(textValue(raw.phonetic, 100)) : null,
    meaning: options.meaning ? meaning : null,
    senses,
    inflections,
    collocations: [],
    examples: [],
  }
}

const parsePhraseDetails = (
  content: string,
  options: ResolvedWordOptions
): GenerateWordDetailsResponseData => {
  const raw = parseModelJson(content, '大模型返回的内容不是有效的 JSON。', '大模型返回格式不正确。')

  const examples: AppWordExample[] = []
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
    senses: [],
    inflections: [],
    collocations: [],
    examples,
  }
}

const resolveOptions = (options?: GenerateWordDetailsOptions): ResolvedWordOptions => {
  return {
    phonetic: options?.phonetic ?? DEFAULT_OPTIONS.phonetic,
    meaning: options?.meaning ?? DEFAULT_OPTIONS.meaning,
    inflections: options?.inflections ?? DEFAULT_OPTIONS.inflections,
    collocations: options?.collocations ?? DEFAULT_OPTIONS.collocations,
    collocation_examples: options?.collocation_examples ?? DEFAULT_OPTIONS.collocation_examples,
    collocation_limit: options?.collocation_limit ?? DEFAULT_OPTIONS.collocation_limit,
    examples_per_collocation:
      options?.examples_per_collocation ?? DEFAULT_OPTIONS.examples_per_collocation,
    examples: options?.examples ?? DEFAULT_OPTIONS.examples,
    example_limit: options?.example_limit ?? DEFAULT_OPTIONS.example_limit,
    overwrite_examples: options?.overwrite_examples ?? DEFAULT_OPTIONS.overwrite_examples,
  }
}

export const generateWordDetails = async (
  word: string,
  kind: 'word' | 'phrase' = 'word',
  options?: GenerateWordDetailsOptions
): Promise<GenerateWordDetailsResponseData> => {
  const resolved = resolveOptions(options)
  const systemPrompt = kind === 'phrase' ? phraseSystemPrompt(resolved) : wordSystemPrompt(resolved)
  const content = await chatCompletion(systemPrompt, JSON.stringify({ word }), 0.2)
  return kind === 'phrase'
    ? parsePhraseDetails(content, resolved)
    : parseWordDetails(content, resolved)
}
