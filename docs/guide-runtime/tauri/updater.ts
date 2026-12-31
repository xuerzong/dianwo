export interface Update {
  version: string
  downloadAndInstall: () => Promise<void>
}

export const check = async (): Promise<Update | null> => {
  return null
}
