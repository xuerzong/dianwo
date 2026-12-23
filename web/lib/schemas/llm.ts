import type { AppWordCollocation, AppWordExample, AppWordInflection, AppWordSense } from './app'
import { z } from 'zod'

export const GenerateWordDetailsOptions = z
  .object({
    phonetic: z.boolean().optional(),
    meaning: z.boolean().optional(),
    inflections: z.boolean().optional(),
    collocations: z.boolean().optional(),
    collocation_examples: z.boolean().optional(),
    collocation_limit: z.number().int().min(0).max(20).optional(),
    examples_per_collocation: z.number().int().min(0).max(10).optional(),
    examples: z.boolean().optional(),
    example_limit: z.number().int().min(0).max(10).optional(),
    overwrite_examples: z.boolean().optional(),
  })
  .optional()

export type GenerateWordDetailsOptions = z.infer<typeof GenerateWordDetailsOptions>

export const TranslateSentenceRequestData = z.object({
  text: z.string().trim().min(1).max(2000),
  chunks: z.array(z.string().trim().min(1).max(1000)).max(100),
})

export type TranslateSentenceRequestData = z.infer<typeof TranslateSentenceRequestData>

export const TranslateChineseRequestData = z.object({
  text: z.string().trim().min(1).max(2000),
})

export type TranslateChineseRequestData = z.infer<
  typeof TranslateChineseRequestData
>

export const GenerateWordDetailsRequestData = z.object({
  word: z.string().trim().min(1).max(200),
  kind: z.enum(['word', 'phrase']).default('word'),
  options: GenerateWordDetailsOptions,
})

export type GenerateWordDetailsRequestData = z.infer<typeof GenerateWordDetailsRequestData>

export const TranslateSentenceResponseData = z.object({
  translation: z.string(),
  chunk_translations: z.array(z.string().nullable()),
})

export type TranslateSentenceResponseData = z.infer<typeof TranslateSentenceResponseData>

export const GenerateWordDetailsResponseData = z.object({
  phonetic: z.string().nullable(),
  meaning: z.string().nullable(),
  senses: z.array(z.custom<AppWordSense>()),
  inflections: z.array(z.custom<AppWordInflection>()),
  collocations: z.array(z.custom<AppWordCollocation>()),
  examples: z.array(z.custom<AppWordExample>()),
})

export type GenerateWordDetailsResponseData = z.infer<typeof GenerateWordDetailsResponseData>
