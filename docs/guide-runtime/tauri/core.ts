import { handleGuideCommand } from '../mock-backend'
import {
  getCurrentGuidePreview,
  getGuideInvokePreview,
  getGuidePreviewFromNode,
  rememberGuidePreview,
} from '../preview-runtime'

export class Channel<T = unknown> {
  onmessage: ((message: T) => void) | null = null
}

export const invoke = async <T>(command: string, args?: Record<string, unknown>): Promise<T> => {
  const preview =
    getCurrentGuidePreview() ??
    getGuidePreviewFromNode(document.activeElement) ??
    getGuideInvokePreview() ??
    null
  rememberGuidePreview(preview)
  const runtime = window as Window & {
    __GUIDE_SCENE__?: string
    __GUIDE_PREVIEW__?: { holdSync: boolean; releaseSync?: () => void }
  }
  const previousScene = runtime.__GUIDE_SCENE__
  const previousPreview = runtime.__GUIDE_PREVIEW__
  if (preview) {
    runtime.__GUIDE_SCENE__ = preview.scene
    runtime.__GUIDE_PREVIEW__ = preview
  }
  try {
    return (await handleGuideCommand(command, args ?? {})) as T
  } finally {
    runtime.__GUIDE_SCENE__ = previousScene
    runtime.__GUIDE_PREVIEW__ = previousPreview
  }
}
