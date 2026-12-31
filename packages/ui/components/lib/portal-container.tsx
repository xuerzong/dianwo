import type React from 'react'
import { createContext, useContext } from 'react'

const PortalContainerContext = createContext<HTMLElement | null | undefined>(undefined)

export const PortalContainerProvider: React.FC<
  React.PropsWithChildren<{ container: HTMLElement | null }>
> = ({ container, children }) => {
  return (
    <PortalContainerContext.Provider value={container}>{children}</PortalContainerContext.Provider>
  )
}

export const usePortalContainer = (): HTMLElement | null => {
  const context = useContext(PortalContainerContext)
  if (context === undefined) {
    throw new Error('usePortalContainer must be used inside <PortalContainerProvider>')
  }
  return context
}
