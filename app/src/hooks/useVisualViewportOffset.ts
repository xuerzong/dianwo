import { useEffect } from 'react'

export const useVisualViewportOffset = (): void => {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) {
      return
    }
    const root = document.documentElement
    const update = () => {
      root.style.setProperty(
        '--visual-viewport-offset-top',
        `${Math.max(0, viewport.offsetTop)}px`
      )
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      root.style.removeProperty('--visual-viewport-offset-top')
    }
  }, [])
}
