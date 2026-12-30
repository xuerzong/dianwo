import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CONFIG_STORAGE_KEY, getConfig } from '../../config'
import { isValidEnglishSentence, normalizeSentence } from '../../sentence'
import { MAX_SENTENCE_LENGTH, type ExtensionConfig, type RectSnapshot } from '../../shared'
import AddPanel from '../AddPanel'
import Trigger from '../Trigger'

interface SelectionAppProps {
  host: HTMLElement
}

interface SelectionState {
  text: string
  rect: RectSnapshot
}

interface PanelState {
  key: number
  text: string
  anchor: RectSnapshot | null
}

const snapshotRect = (rect: DOMRect): RectSnapshot => ({
  left: rect.left,
  top: rect.top,
  right: rect.right,
  bottom: rect.bottom,
  width: rect.width,
  height: rect.height,
})

const PORTAL_OVERLAY_PATTERN = /(?:^|\s)_(?:Overlay|MobileOverlay|DrawerOverlay|PageOverlay)_/

/** Ignore events coming from @dianwo.co/ui dialogs portaled into document.body. */
const isPortalUiEvent = (event: Event): boolean => {
  for (const node of event.composedPath()) {
    if (!(node instanceof HTMLElement)) {
      continue
    }
    if (node.getAttribute('role') === 'dialog') {
      return true
    }
    if (typeof node.className === 'string' && PORTAL_OVERLAY_PATTERN.test(node.className)) {
      return true
    }
  }
  return false
}

const SelectionApp: React.FC<SelectionAppProps> = ({ host }) => {
  const [selection, setSelection] = useState<SelectionState | null>(null)
  const [panel, setPanel] = useState<PanelState | null>(null)
  const [enabled, setEnabled] = useState(true)
  const panelOpenRef = useRef(false)
  const panelKeyRef = useRef(0)

  useEffect(() => {
    let active = true
    const loadEnabled = async () => {
      const config = await getConfig()
      if (active) {
        setEnabled(config.enabled)
      }
    }
    loadEnabled()
    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') {
        return
      }
      const change = changes[CONFIG_STORAGE_KEY]
      if (!change) {
        return
      }
      const next = change.newValue as Partial<ExtensionConfig> | undefined
      if (next && typeof next.enabled === 'boolean') {
        setEnabled(next.enabled)
      }
    }
    chrome.storage.onChanged.addListener(handleStorageChange)
    return () => {
      active = false
      chrome.storage.onChanged.removeListener(handleStorageChange)
    }
  }, [])

  const openPanel = useCallback((text: string, anchor: RectSnapshot | null) => {
    panelKeyRef.current += 1
    panelOpenRef.current = true
    setSelection(null)
    setPanel({ key: panelKeyRef.current, text, anchor })
  }, [])

  const closePanel = useCallback(() => {
    panelOpenRef.current = false
    setPanel(null)
  }, [])

  useEffect(() => {
    if (enabled) {
      return
    }
    closePanel()
    setSelection(null)
  }, [enabled, closePanel])

  useEffect(() => {
    let selectionTimer: number | undefined

    const hideSelection = () => {
      setSelection(null)
    }

    const checkSelection = () => {
      if (!enabled || panelOpenRef.current) {
        return
      }
      const currentSelection = window.getSelection()
      if (!currentSelection || currentSelection.rangeCount === 0 || currentSelection.isCollapsed) {
        hideSelection()
        return
      }
      const text = normalizeSentence(currentSelection.toString())
      if (!isValidEnglishSentence(text)) {
        hideSelection()
        return
      }
      const range = currentSelection.getRangeAt(0)
      const rects = range.getClientRects()
      const rect = rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect()
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        hideSelection()
        return
      }
      setSelection({ text, rect: snapshotRect(rect) })
    }

    const scheduleCheckSelection = () => {
      if (selectionTimer !== undefined) {
        window.clearTimeout(selectionTimer)
      }
      selectionTimer = window.setTimeout(() => {
        selectionTimer = undefined
        checkSelection()
      }, 0)
    }

    const handleMouseUp = (event: MouseEvent) => {
      if (event.composedPath().includes(host) || isPortalUiEvent(event)) {
        return
      }
      scheduleCheckSelection()
    }

    const handleKeyUp = (event: KeyboardEvent) => {
      if (isPortalUiEvent(event)) {
        return
      }
      if (event.key === 'Escape') {
        closePanel()
        hideSelection()
        return
      }
      if (
        event.key === 'Shift' ||
        event.key.startsWith('Arrow') ||
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a')
      ) {
        scheduleCheckSelection()
      }
    }

    const handleMouseDown = (event: MouseEvent) => {
      if (event.composedPath().includes(host) || isPortalUiEvent(event)) {
        return
      }
      hideSelection()
      if (panelOpenRef.current) {
        closePanel()
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isPortalUiEvent(event)) {
        return
      }
      if (event.key === 'Escape' && panelOpenRef.current) {
        closePanel()
        hideSelection()
      }
    }

    const handleScroll = () => {
      hideSelection()
    }

    const handleResize = () => {
      hideSelection()
    }

    const handleMessage = (message: unknown) => {
      if (!enabled || !message || typeof message !== 'object' || !('type' in message)) {
        return
      }
      if (message.type !== 'show-panel' || !('text' in message)) {
        return
      }
      const text = normalizeSentence(String(message.text ?? ''))
      if (!isValidEnglishSentence(text)) {
        return
      }
      openPanel(text.slice(0, MAX_SENTENCE_LENGTH), null)
    }

    document.addEventListener('mouseup', handleMouseUp, true)
    document.addEventListener('keyup', handleKeyUp, true)
    document.addEventListener('mousedown', handleMouseDown, true)
    document.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    chrome.runtime.onMessage.addListener(handleMessage)

    return () => {
      if (selectionTimer !== undefined) {
        window.clearTimeout(selectionTimer)
      }
      document.removeEventListener('mouseup', handleMouseUp, true)
      document.removeEventListener('keyup', handleKeyUp, true)
      document.removeEventListener('mousedown', handleMouseDown, true)
      document.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
      chrome.runtime.onMessage.removeListener(handleMessage)
    }
  }, [host, openPanel, closePanel, enabled])

  return (
    <>
      {selection && !panel ? (
        <Trigger
          rect={selection.rect}
          onClick={() => {
            openPanel(selection.text, selection.rect)
          }}
        />
      ) : null}
      {panel ? (
        <AddPanel key={panel.key} text={panel.text} anchor={panel.anchor} onClose={closePanel} />
      ) : null}
    </>
  )
}

export default SelectionApp
