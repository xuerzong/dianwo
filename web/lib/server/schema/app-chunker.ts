import { z } from 'zod'
import type { AppChunk, AppUnit } from './app'

export const AppPreviewChunksSchema = z.object({
  text: z.string({ error: '请输入需要分块的文本' }),
  chunks: z
    .array(z.string({ error: '分块内容必须是字符串' }))
    .nullable()
    .optional(),
})

export type AppPreviewChunksInput = z.infer<typeof AppPreviewChunksSchema>

export interface AppPreviewChunksResponse {
  text: string
  chunks: AppChunk[]
  units: AppUnit[]
  sentence_count: number
}
