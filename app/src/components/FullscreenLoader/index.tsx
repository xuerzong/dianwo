import type React from 'react'
import { useSyncExternalStore } from 'react'
import { Spinner } from '@dianwo.co/ui'
import { cx } from '@/utils'
import s from './index.module.less'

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
  const indeterminate = total <= 0
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 35

  return (
    <div
      className={cx(s.Loader, !visible && s.Hidden)}
      role="status"
      aria-label="加载中"
      aria-hidden={!visible}
    >
      <Spinner className={s.Spin} />
      {showProgress && (
        <>
          <div
            className={s.Progress}
            data-indeterminate={indeterminate ? '' : undefined}
            role="progressbar"
            aria-label="进度"
            aria-valuemin={0}
            aria-valuemax={total > 0 ? total : undefined}
            aria-valuenow={total > 0 ? done : undefined}
          >
            <span className={s.ProgressFill} style={{ width: `${percent}%` }} />
          </div>
          {label && (
            <div className={s.Count} aria-live="polite">
              {label}
            </div>
          )}
        </>
      )}
    </div>
  )
}
