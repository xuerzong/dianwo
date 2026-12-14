import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * Go back in history, falling back to a fixed path when the page was opened
 * directly and there is no in-app page to return to.
 */
export const useGoBack = (fallback: string): (() => void) => {
  const navigate = useNavigate()
  const location = useLocation()

  return useCallback(() => {
    if (location.key !== 'default') {
      navigate(-1)
    } else {
      navigate(fallback)
    }
  }, [fallback, location.key, navigate])
}
