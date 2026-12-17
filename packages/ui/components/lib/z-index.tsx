import { createContext, useContext, useLayoutEffect, useState } from 'react'

const createZIndexCounter = () => {
  let current = 1000
  return () => {
    current += 1
    return current
  }
}

const fallbackNextZIndex = createZIndexCounter()
const ZIndexContext = createContext<() => number>(fallbackNextZIndex)

export const ZIndexProvider = ZIndexContext.Provider

/** Allocate a fresh z-index whenever a dialog opens. */
export const useDialogZIndex = (open: boolean): number => {
  const nextZIndex = useContext(ZIndexContext)
  const [zIndex, setZIndex] = useState(0)

  useLayoutEffect(() => {
    if (open) {
      setZIndex(nextZIndex())
    }
  }, [nextZIndex, open])

  return zIndex
}
