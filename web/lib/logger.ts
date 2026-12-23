export const logger = {
  error: (context: unknown, message?: string) => {
    if (message) {
      console.error(message, context)
    } else {
      console.error(context)
    }
  },
}
