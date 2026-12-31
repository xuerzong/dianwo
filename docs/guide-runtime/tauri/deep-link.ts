export const getCurrent = async (): Promise<string[] | null> => {
  return null
}

export const onOpenUrl = async (_handler: (urls: string[]) => void): Promise<() => void> => {
  return () => undefined
}
