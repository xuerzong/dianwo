import type React from 'react'
import { useSyncExternalStore } from 'react'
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
      <svg
        className={s.Mark}
        width="139"
        height="111"
        viewBox="0 0 139 111"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M0 90.88V0H24.576C33.536 0 41.088 1.74933 47.232 5.248C53.4613 8.74667 58.1973 13.9093 61.44 20.736C64.6827 27.4773 66.304 35.712 66.304 45.44C66.304 55.168 64.6827 63.4027 61.44 70.144C58.1973 76.8853 53.4613 82.048 47.232 85.632C41.088 89.1307 33.536 90.88 24.576 90.88H0ZM23.04 70.656H25.344C31.1467 70.656 35.4987 68.5653 38.4 64.384C41.3013 60.2027 42.752 53.888 42.752 45.44C42.752 36.992 41.3013 30.6773 38.4 26.496C35.4987 22.3147 31.1467 20.224 25.344 20.224H23.04V70.656Z"
          fill="currentColor"
        />
        <path
          className={s.Cursor}
          d="M77.518 110.08V90.88H138.958V110.08H77.518Z"
          fill="currentColor"
        />
      </svg>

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
