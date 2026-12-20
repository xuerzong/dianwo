import { z } from 'zod'
import type { AppChunk, AppUnit } from './app'

export const PreviewChunksRequestData = z.object({
  text: z.string({ error: '请输入需要分块的文本' }),
  chunks: z
    .array(z.string({ error: '分块内容必须是字符串' }))
    .nullable()
    .optional(),
})

export type PreviewChunksRequestData = z.infer<typeof PreviewChunksRequestData>

export const PreviewChunksResponseData = z.object({
  text: z.string(),
  chunks: z.array(z.custom<AppChunk>()),
  units: z.array(z.custom<AppUnit>()),
  sentence_count: z.number(),
})

export type PreviewChunksResponseData = z.infer<typeof PreviewChunksResponseData>
