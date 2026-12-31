export const getCurrentWindow = () => {
  return {
    setTheme: async (_theme: string) => undefined,
    setBackgroundColor: async (_color: [number, number, number, number]) => undefined,
    startDragging: async () => undefined,
  }
}
