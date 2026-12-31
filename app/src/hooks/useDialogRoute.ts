import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEmbed } from '@/context/EmbedContext'

export const DIALOG_PARAM = 'dialog'

export interface DialogRouteController {
  open: boolean
  openDialog: () => void
  closeDialog: () => void
  clearDialog: () => void
}

const readHistoryIndex = (): number => {
  return (window.history.state as { idx?: number } | null)?.idx ?? 0
}

const readDialogName = (search: string): string | null => {
  const query = search.startsWith('?') ? search.slice(1) : search
  return new URLSearchParams(query).get(DIALOG_PARAM)
}

/**
 * Drive a dialog's open state from the `dialog` query parameter on the current page.
 *
 * Opening pushes a new history entry with the same pathname, so the page stays mounted
 * (draft state and scroll position are preserved) and a mobile back gesture closes the dialog.
 */
export const useDialogRoute = (name: string): DialogRouteController => {
  const location = useLocation()
  const navigate = useNavigate()
  const { embedded } = useEmbed()
  const [searchParams] = useSearchParams()
  const open = searchParams.get(DIALOG_PARAM) === name
  const closingRef = useRef(false)

  useEffect(() => {
    closingRef.current = false
  }, [location.key])

  const goToSearch = useCallback(
    (next: URLSearchParams, replace: boolean, flushSync = false) => {
      const search = next.toString()
      navigate(
        {
          pathname: location.pathname,
          search: search ? `?${search}` : '',
          hash: location.hash,
        },
        { replace, flushSync }
      )
    },
    [location.hash, location.pathname, navigate]
  )

  const openDialog = useCallback(() => {
    if (readDialogName(location.search) === name) {
      return
    }
    const next = new URLSearchParams(searchParams)
    next.set(DIALOG_PARAM, name)
    closingRef.current = false
    goToSearch(next, false, true)
  }, [goToSearch, location.search, name, searchParams])

  const clearDialog = useCallback(() => {
    if (readDialogName(location.search) !== name) {
      return
    }
    const next = new URLSearchParams(searchParams)
    next.delete(DIALOG_PARAM)
    goToSearch(next, true)
  }, [goToSearch, location.search, name, searchParams])

  const closeDialog = useCallback(() => {
    if (readDialogName(location.search) !== name) {
      return
    }
    if (closingRef.current) {
      return
    }
    closingRef.current = true
    if (!embedded && readHistoryIndex() > 0) {
      navigate(-1)
      return
    }
    const next = new URLSearchParams(searchParams)
    next.delete(DIALOG_PARAM)
    goToSearch(next, true)
  }, [embedded, goToSearch, location.search, name, navigate, searchParams])

  return useMemo<DialogRouteController>(
    () => ({ open, openDialog, closeDialog, clearDialog }),
    [clearDialog, closeDialog, open, openDialog]
  )
}
