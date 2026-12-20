import type React from 'react'
import { useSyncExternalStore } from 'react'
import { Loader } from '@dianwo.co/ui'

export interface FullscreenLoaderState {
  visible: boolean
  showProgress: boolean
  done: number
  total: number
  label: string | null
}

let state: FullscreenLoaderState = {
  visible: false,
  showProgress: true,
  done: 0,
  total: 0,
  label: null,
}

const listeners = new Set<() => void>()

const update = (patch: Partial<FullscreenLoaderState>) => {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

export const fullscreenLoader = {
  show(options: { progress?: boolean; label?: string } = {}) {
    update({
      visible: true,
      showProgress: options.progress !== false,
      done: 0,
      total: 0,
      label: options.label ?? null,
    })
  },
  hidden() {
    if (!state.visible) {
      return
    }
    update({ visible: false })
  },
  progress(done: number, total: number) {
    if (!state.visible) {
      return
    }
    if (state.done === done && state.total === total) {
      return
    }
    update({ done, total })
  },
  setLabel(label: string | null) {
    if (!state.visible) {
      return
    }
    if (state.label === label) {
      return
    }
    update({ label })
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  getSnapshot() {
    return state
  },
}

export const FullscreenLoader: React.FC = () => {
  const { visible, showProgress, done, total, label } = useSyncExternalStore(
    fullscreenLoader.subscribe,
    fullscreenLoader.getSnapshot
  )

  return (
    <Loader
      fullscreen
      visible={visible}
      showProgress={showProgress}
      done={done}
      total={total}
      label={label}
    />
  )
}
