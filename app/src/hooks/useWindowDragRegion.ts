import { useEffect } from 'react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { isTauri } from '@/utils'

const INTERACTIVE_SELECTOR = [
  'a',
  'button',
  'input',
  'textarea',
  'select',
  'option',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[contenteditable="true"]',
  '[data-no-drag]',
].join(',')

const DRAG_REGION_ROWS = 2

export const useWindowDragRegion = (enabled = true): void => {
  useEffect(() => {
    if (!enabled || !isTauri()) {
      return
    }
    const appWindow = getCurrentWindow()
    const handleMouseDown = (event: MouseEvent) => {
      if (event.button !== 0 || event.buttons !== 1) {
        return
      }
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest(INTERACTIVE_SELECTOR)) {
        return
      }
      const root = document.documentElement
      const rootFontSize = Number.parseFloat(window.getComputedStyle(root).fontSize) || 16
      if (event.clientY > rootFontSize * DRAG_REGION_ROWS) {
        return
      }
      event.preventDefault()
      if (event.detail === 2) {
        appWindow.toggleMaximize().catch((error) => {
          console.error('[window] toggle maximize failed', error)
        })
      } else {
        appWindow.startDragging().catch((error) => {
          console.error('[window] start dragging failed', error)
        })
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
    }
  }, [enabled])
}
