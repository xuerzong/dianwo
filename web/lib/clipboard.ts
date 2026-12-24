import copy from 'copy-to-clipboard'

export const copyText = async (text: string): Promise<boolean> => {
  try {
    return await copy(text)
  } catch {
    return false
  }
}
