interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
  readonly SSR: boolean
  readonly VITE_REMOTE_API_BASE_URL?: string
  readonly VITE_WEB_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.less' {
  const classes: { readonly [key: string]: string }
  export default classes
}

declare module '*.css' {
  const classes: { readonly [key: string]: string }
  export default classes
}

declare module '*.css?*' {
  const classes: { readonly [key: string]: string }
  export default classes
}

declare module '*?guide-preview'
