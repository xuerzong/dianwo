import { NextRequest, NextResponse } from 'next/server'
import { isMarkdownPreferred, rewritePath } from 'fumadocs-core/negotiation'

const { rewrite: rewriteDocs } = rewritePath('/{*path}', '/llms.mdx/{*path}.md')

const isReservedPath = (pathname: string): boolean => {
  return (
    pathname.startsWith('/llms') ||
    pathname.startsWith('/og/') ||
    pathname === '/api/search' ||
    pathname.startsWith('/api/search/')
  )
}

const proxy = (request: NextRequest) => {
  const { pathname } = request.nextUrl
  // files like `/page.md` are served by the rewrites of the Next.js config
  if (!isMarkdownPreferred(request) || /\.(md|txt)$/.test(pathname) || isReservedPath(pathname)) {
    return NextResponse.next()
  }

  const result = pathname === '/' ? '/llms.mdx/index.md' : rewriteDocs(pathname)

  if (result) {
    return NextResponse.rewrite(new URL(result, request.nextUrl), {
      // this URL has two representations, selected by `Accept`
      headers: { Vary: 'Accept' },
    })
  }

  return NextResponse.next()
}

export default proxy
