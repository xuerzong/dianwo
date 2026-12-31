import type { QueryClient } from '@tanstack/react-query'
import { createAuthSessionStore, setAuthStoreResolver, type AuthSessionStore } from '../../app/src/api/remote'
import { createMemoryStorage } from './memory-storage'

export interface GuidePreviewRuntime {
  id: string
  scene: string
  root: HTMLElement
  stage: HTMLElement
  storage: Storage
  authStore: AuthSessionStore
  queryClient: QueryClient | null
  holdSync: boolean
  releaseSync?: () => void
}

const GUIDE_STORAGE_PREFIX = 'dianwo.'
const DOC_STORAGE_PREFIX = 'dianwo.web.'

let currentPreview: GuidePreviewRuntime | null = null
let lastPreview: GuidePreviewRuntime | null = null
let uiPreview: GuidePreviewRuntime | null = null
const previews = new Map<string, GuidePreviewRuntime>()
let storagePatched = false
let exclusiveQueue: Promise<void> = Promise.resolve()

const isGuideStorageKey = (key: string): boolean => {
  return key.startsWith(GUIDE_STORAGE_PREFIX) && !key.startsWith(DOC_STORAGE_PREFIX)
}

const fallbackStorage = createMemoryStorage()
const fallbackAuthStore = createAuthSessionStore()

const activePreview = (): GuidePreviewRuntime | null => {
  return currentPreview ?? uiPreview ?? lastPreview
}

export const getGuideInvokePreview = (): GuidePreviewRuntime | null => {
  return uiPreview ?? currentPreview ?? lastPreview
}

const resolveStorage = (): Storage => {
  return activePreview()?.storage ?? fallbackStorage
}

export const getGuidePreviewFromNode = (node: Node | null): GuidePreviewRuntime | null => {
  if (!node) {
    return null
  }
  const element = node instanceof Element ? node : node.parentElement
  const stage = element?.closest('[data-guide-preview]')
  if (!stage) {
    return null
  }
  for (const preview of previews.values()) {
    if (preview.stage === stage || preview.root === stage || stage.contains(preview.root)) {
      return preview
    }
  }
  return null
}

export const getCurrentGuidePreview = (): GuidePreviewRuntime | null => {
  return activePreview()
}

export const rememberGuidePreview = (preview: GuidePreviewRuntime | null): void => {
  if (preview) {
    lastPreview = preview
    uiPreview = preview
  }
}

export const runWithGuidePreview = <T>(preview: GuidePreviewRuntime, fn: () => T): T => {
  const previous = currentPreview
  currentPreview = preview
  lastPreview = preview
  try {
    const result = fn()
    if (result instanceof Promise) {
      return result.finally(() => {
        currentPreview = previous
      }) as T
    }
    currentPreview = previous
    return result
  } catch (error) {
    currentPreview = previous
    throw error
  }
}

export const runGuideExclusive = async <T>(
  preview: GuidePreviewRuntime,
  fn: () => Promise<T>
): Promise<T> => {
  let release: () => void = () => undefined
  const previous = exclusiveQueue
  exclusiveQueue = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    return await runWithGuidePreview(preview, fn)
  } finally {
    release()
  }
}

export const createGuidePreviewRuntime = (
  scene: string,
  root: HTMLElement,
  stage: HTMLElement
): GuidePreviewRuntime => {
  const runtime: GuidePreviewRuntime = {
    id: `${scene}-${Math.random().toString(36).slice(2)}`,
    scene,
    root,
    stage,
    storage: createMemoryStorage(),
    authStore: createAuthSessionStore(),
    queryClient: null,
    holdSync: false,
  }
  previews.set(runtime.id, runtime)
  return runtime
}

export const disposeGuidePreviewRuntime = (runtime: GuidePreviewRuntime): void => {
  previews.delete(runtime.id)
  if (currentPreview?.id === runtime.id) {
    currentPreview = null
  }
  if (lastPreview?.id === runtime.id) {
    lastPreview = null
  }
  if (uiPreview?.id === runtime.id) {
    uiPreview = null
  }
}

export const installGuidePreviewIsolation = (): void => {
  if (typeof window === 'undefined' || storagePatched) {
    return
  }
  storagePatched = true
  setAuthStoreResolver(() => activePreview()?.authStore ?? fallbackAuthStore)

  const rememberFromEvent = (event: Event) => {
    rememberGuidePreview(getGuidePreviewFromNode(event.target instanceof Node ? event.target : null))
  }
  document.addEventListener('pointerdown', rememberFromEvent, true)
  document.addEventListener('focusin', rememberFromEvent, true)
  document.addEventListener('keydown', rememberFromEvent, true)

  const originalGetItem = Storage.prototype.getItem
  const originalSetItem = Storage.prototype.setItem
  const originalRemoveItem = Storage.prototype.removeItem
  const originalClear = Storage.prototype.clear
  const originalKey = Storage.prototype.key

  Storage.prototype.getItem = function getItem(key: string) {
    if (this === window.localStorage && isGuideStorageKey(key)) {
      return resolveStorage().getItem(key)
    }
    return originalGetItem.call(this, key)
  }
  Storage.prototype.setItem = function setItem(key: string, value: string) {
    if (this === window.localStorage && isGuideStorageKey(key)) {
      resolveStorage().setItem(key, value)
      return
    }
    originalSetItem.call(this, key, value)
  }
  Storage.prototype.removeItem = function removeItem(key: string) {
    if (this === window.localStorage && isGuideStorageKey(key)) {
      resolveStorage().removeItem(key)
      return
    }
    originalRemoveItem.call(this, key)
  }
  Storage.prototype.clear = function clear() {
    if (this === window.localStorage && currentPreview) {
      resolveStorage().clear()
      return
    }
    originalClear.call(this)
  }
  Storage.prototype.key = function key(index: number) {
    if (this === window.localStorage && currentPreview) {
      return resolveStorage().key(index)
    }
    return originalKey.call(this, index)
  }
}
