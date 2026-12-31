'use client'

import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import GuideMarks from '@/components/GuideMarks'
import { findGuideTarget, releaseGuideFocus, runGuideActions } from '@/guide-runtime/actions'
import { GUIDE_DEMO_USER, installGuideFetch } from '@/guide-runtime/install-fetch'
import { installGuideToast } from '@/guide-runtime/install-toast'
import { installGuideTauri } from '@/guide-runtime/install-tauri'
import {
  installGuideFocusGuard,
  installGuideKeyboardIsolation,
  waitForGuideReady,
} from '@/guide-runtime/player'
import {
  createGuidePreviewRuntime,
  disposeGuidePreviewRuntime,
  installGuidePreviewIsolation,
  rememberGuidePreview,
  runGuideExclusive,
  runWithGuidePreview,
  type GuidePreviewRuntime,
} from '@/guide-runtime/preview-runtime'
import { guideScenes, type GuideMarkTarget } from '@/guide-runtime/scenes'
import s from './index.module.less'

interface GuidePreviewProps {
  scene: string
  onReady?: () => void
}

const AUTH_STORAGE_KEY = 'dianwo.auth.v1'
const FIRST_ENTRY_KEY = 'dianwo.models.first-entry.v1'

const wait = (ms: number): Promise<void> => {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

const hashToPath = (hash?: string): string => {
  if (!hash) {
    return '/'
  }
  return hash.startsWith('#') ? hash.slice(1) : hash
}

const waitForGuideMarks = async (
  marks: GuideMarkTarget[] | undefined,
  root: HTMLElement,
  timeout = 4000,
  isCancelled?: () => boolean
): Promise<void> => {
  if (!marks?.length) {
    return
  }
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (isCancelled?.()) {
      return
    }
    if (!root.isConnected) {
      return
    }
    const missing = marks.filter((mark) => !findGuideTarget(mark, root))
    if (missing.length === 0) {
      return
    }
    await wait(50)
  }
}

const prepareRuntime = (preview: GuidePreviewRuntime): void => {
  const scene = guideScenes[preview.scene]
  installGuidePreviewIsolation()
  installGuideFetch()
  installGuideToast()
  installGuideKeyboardIsolation()
  runWithGuidePreview(preview, () => {
    try {
      preview.storage.setItem(FIRST_ENTRY_KEY, '1')
      preview.storage.removeItem('dianwo.settings.v1')
      preview.storage.removeItem('dianwo.sidebar.collapsed')
      if (scene?.auth) {
        const session = {
          token: 'demo-token',
          user: GUIDE_DEMO_USER,
        }
        preview.storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
        preview.authStore.session = session
        preview.authStore.sessionLoaded = true
      } else {
        preview.storage.removeItem(AUTH_STORAGE_KEY)
        preview.authStore.session = null
        preview.authStore.sessionLoaded = true
      }
    } catch {
      // Ignore storage failures in the preview.
    }
  })
}

const GuidePreview: React.FC<GuidePreviewProps> = ({ scene, onReady }) => {
  const config = guideScenes[scene]
  const stageRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const previewRef = useRef<GuidePreviewRuntime | null>(null)
  const [AppView, setAppView] = useState<React.ReactNode>(null)
  const [ready, setReady] = useState(false)
  const [rootEl, setRootEl] = useState<HTMLElement | null>(null)
  const [stageEl, setStageEl] = useState<HTMLElement | null>(null)
  const [bootError, setBootError] = useState<string | null>(null)
  const [hostDark, setHostDark] = useState(false)
  const [hostTheme, setHostTheme] = useState('light')
  const onReadyRef = useRef(onReady)

  useEffect(() => {
    onReadyRef.current = onReady
  }, [onReady])

  useEffect(() => {
    setRootEl(rootRef.current)
    setStageEl(stageRef.current)
  }, [AppView])

  useEffect(() => {
    const syncTheme = () => {
      const host = document.documentElement
      const dark = host.classList.contains('dark')
      setHostDark(dark)
      setHostTheme(host.dataset.theme ?? (dark ? 'dark' : 'light'))
    }
    syncTheme()
    const observer = new MutationObserver(syncTheme)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    })
    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const isCancelled = () => cancelled

    const boot = async () => {
      if (!config) {
        onReadyRef.current?.()
        return
      }
      if (!rootRef.current || !stageRef.current) {
        return
      }
      installGuideFocusGuard()
      const preview = createGuidePreviewRuntime(scene, rootRef.current, stageRef.current)
      previewRef.current = preview
      prepareRuntime(preview)

      await runGuideExclusive(preview, async () => {
        if (cancelled) {
          return
        }
        if (config.login) {
          const { bootGuideLogin } = await import('@/guide-runtime/boot-login')
          const view = await bootGuideLogin(preview)
          if (!cancelled) {
            setAppView(view)
          }
        } else {
          installGuideTauri()
          const { bootGuideShot } = await import('@/guide-runtime/boot-shot')
          const view = await bootGuideShot(preview, hashToPath(config.hash))
          if (!cancelled) {
            setAppView(view)
          }
        }
        if (cancelled) {
          return
        }
        if (rootRef.current) {
          preview.root = rootRef.current
        }
        if (stageRef.current) {
          preview.stage = stageRef.current
        }
        await wait(config.login ? 80 : 120)
        await waitForGuideReady(config, preview.root, 4000, isCancelled)
        rememberGuidePreview(preview)
        await runGuideActions(config.actions, {
          isCancelled,
          root: preview.root,
        })
        if (preview.scene === 'syncing') {
          const started = Date.now()
          while (Date.now() - started < 4000) {
            if ((preview.root.innerText || '').includes('正在同步')) {
              break
            }
            await wait(80)
          }
        } else {
          await wait(160)
        }
        await waitForGuideMarks(config.marks, preview.root, 4000, isCancelled)
        releaseGuideFocus(preview.root)
      })

      if (!cancelled) {
        setReady(true)
        onReadyRef.current?.()
      }
    }

    boot().catch((error: unknown) => {
      if (!cancelled) {
        setBootError(error instanceof Error ? error.message : String(error))
        onReadyRef.current?.()
      }
    })
    return () => {
      cancelled = true
      if (previewRef.current) {
        disposeGuidePreviewRuntime(previewRef.current)
        previewRef.current = null
      }
    }
  }, [config, scene])

  if (!config) {
    return <div className={s.Missing}>未找到演示场景</div>
  }

  return (
    <div
      ref={stageRef}
      className={`${s.Preview}${hostDark ? ' dark' : ''}`}
      data-guide-preview=""
      data-theme={hostTheme}
      style={{ colorScheme: hostDark ? 'dark' : 'light' }}
    >
      <div ref={rootRef} className={s.Root}>
        {bootError ? <div className={s.Missing}>{bootError}</div> : AppView}
      </div>
      {ready && config.marks ? <GuideMarks marks={config.marks} root={rootEl} stage={stageEl} /> : null}
    </div>
  )
}

export default GuidePreview
