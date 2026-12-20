import type { AppWordCollocation, AppWordExample, AppWordInflection, AppWordSense } from './app'
import { z } from 'zod'

export const AppLlmWordOptionsSchema = z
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

export type AppLlmWordOptions = z.infer<typeof AppLlmWordOptionsSchema>

export const AppLlmTranslateSentenceSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  chunks: z.array(z.string().trim().min(1).max(1000)).max(100),
})

export type AppLlmTranslateSentenceInput = z.infer<typeof AppLlmTranslateSentenceSchema>

export const AppLlmTranslateChineseToEnglishSchema = z.object({
  text: z.string().trim().min(1).max(2000),
})

export type AppLlmTranslateChineseToEnglishInput = z.infer<
  typeof AppLlmTranslateChineseToEnglishSchema
>

export const AppLlmGenerateWordDetailsSchema = z.object({
  word: z.string().trim().min(1).max(200),
  kind: z.enum(['word', 'phrase']).default('word'),
  options: AppLlmWordOptionsSchema,
})

export type AppLlmGenerateWordDetailsInput = z.infer<typeof AppLlmGenerateWordDetailsSchema>

export interface AppSentenceTranslation {
  translation: string
  chunk_translations: Array<string | null>
}

export interface AppWordDetails {
  phonetic: string | null
  meaning: string | null
  senses: AppWordSense[]
  inflections: AppWordInflection[]
  collocations: AppWordCollocation[]
  examples: AppWordExample[]
}
