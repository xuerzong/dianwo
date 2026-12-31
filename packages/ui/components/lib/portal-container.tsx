import type React from 'react'
import { createContext, useContext } from 'react'

const PortalContainerContext = createContext<HTMLElement | null>(null)

export const PortalContainerProvider: React.FC<
  React.PropsWithChildren<{ container: HTMLElement | null }>
> = ({ container, children }) => {
  return (
    <PortalContainerContext.Provider value={container}>{children}</PortalContainerContext.Provider>
  )
}

export const usePortalContainer = (): HTMLElement | undefined => {
  return useContext(PortalContainerContext) ?? undefined
}
