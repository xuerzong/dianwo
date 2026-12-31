import { useSyncExternalStore } from 'react'
import { useEmbed } from '@/context/EmbedContext'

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
  const { embedded } = useEmbed()
  const mobile = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  if (embedded) {
    return false
  }
  return mobile
}
