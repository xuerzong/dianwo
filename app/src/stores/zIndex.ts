import { create } from 'zustand'

interface ZIndexState {
  zIndex: number
  nextZIndex: () => number
}

export const useZIndexStore = create<ZIndexState>((set, get) => ({
  zIndex: 1000,
  nextZIndex: () => {
    const next = get().zIndex + 1
    set({ zIndex: next })
    return next
  },
}))
