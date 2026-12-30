export const SITE_URL = 'https://dianwo.cc'
export const repositoryUrl = 'https://github.com/xuerzong/dianwo'
export const docsUrl = '/docs'

export const APP_URL = (() => {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  return process.env.NODE_ENV === 'development' ? 'http://localhost:9898' : 'https://dash.dianwo.cc'
})()
