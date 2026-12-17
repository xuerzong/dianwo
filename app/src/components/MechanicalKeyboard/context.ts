import { createContext, useCallback, useContext, useSyncExternalStore } from 'react'
import type { KeyboardTheme } from './constants'

export type KeySource = 'pointer' | 'physical'

export interface KeyStore {
  get: (id: string) => boolean
  set: (id: string, value: boolean) => void
  subscribe: (id: string, listener: () => void) => () => void
}

export const createKeyStore = (): KeyStore => {
  const active = new Set<string>()
  const listeners = new Map<string, Set<() => void>>()

  return {
    get: (id) => active.has(id),
    set: (id, value) => {
      if (active.has(id) === value) {
        return
      }

      if (value) {
        active.add(id)
      } else {
        active.delete(id)
      }

      listeners.get(id)?.forEach((listener) => listener())
    },
    subscribe: (id, listener) => {
      let bucket = listeners.get(id)

      if (!bucket) {
        bucket = new Set()
        listeners.set(id, bucket)
      }

      bucket.add(listener)

      return () => {
        bucket.delete(listener)
        if (bucket.size === 0) {
          listeners.delete(id)
        }
      }
    },
  }
}

export interface MechanicalKeyboardContextValue {
  ids: string
  theme: KeyboardTheme
  store: KeyStore
  press: (code: string, source: KeySource) => void
  release: (code: string, source: KeySource) => void
  disabled: boolean
}

export const MechanicalKeyboardContext = createContext<MechanicalKeyboardContextValue | null>(null)

export const useMechanicalKeyboard = () => {
  const context = useContext(MechanicalKeyboardContext)

  if (!context) {
    throw new Error('Keycaps must render inside MechanicalKeyboard')
  }

  return context
}

export const useKeyState = (store: KeyStore, id: string) => {
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe(id, listener),
    [id, store]
  )

  return useSyncExternalStore(
    subscribe,
    () => store.get(id),
    () => false
  )
}
