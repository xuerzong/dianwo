import type React from 'react'
import { createContext, useContext } from 'react'

export interface EmbedContextValue {
  embedded: boolean
  themeRoot: HTMLElement | null
}

const EmbedContext = createContext<EmbedContextValue>({
  embedded: false,
  themeRoot: null,
})

export const EmbedProvider: React.FC<React.PropsWithChildren<EmbedContextValue>> = ({
  embedded,
  themeRoot,
  children,
}) => {
  return <EmbedContext.Provider value={{ embedded, themeRoot }}>{children}</EmbedContext.Provider>
}

export const useEmbed = (): EmbedContextValue => {
  return useContext(EmbedContext)
}
