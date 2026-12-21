import { useSyncExternalStore } from 'react'

const MOBILE_VIEWPORT_QUERY = '(max-width: 640px)'

const subscribe = (onChange: () => void): (() => void) => {
  const media = window.matchMedia(MOBILE_VIEWPORT_QUERY)
  media.addEventListener('change', onChange)
  return () => {
    media.removeEventListener('change', onChange)
  }
}

const getSnapshot = (): boolean => {
  return window.matchMedia(MOBILE_VIEWPORT_QUERY).matches
}

const getServerSnapshot = (): boolean => false

export const useIsMobileViewport = (): boolean => {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
