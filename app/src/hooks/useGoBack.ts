import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

/**
 * Go back in history, falling back to a fixed path when the page was opened
 * directly and there is no in-app page to return to.
 */
export const useGoBack = (fallback: string): (() => void) => {
  const navigate = useNavigate()

  return useCallback(() => {
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (index > 0) {
      navigate(-1)
    } else {
      navigate(fallback, { replace: true })
    }
  }, [fallback, navigate])
}
