import { useLayoutEffect, useState } from 'react'
import { useZIndexStore } from '@/stores/zIndex'

/** Allocate a fresh global z-index whenever a dialog opens. */
export const useDialogZIndex = (open: boolean): number => {
  const nextZIndex = useZIndexStore((state) => state.nextZIndex)
  const [zIndex, setZIndex] = useState(0)

  useLayoutEffect(() => {
    if (open) setZIndex(nextZIndex())
  }, [nextZIndex, open])

  return zIndex
}
