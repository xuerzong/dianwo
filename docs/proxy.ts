import { NextRequest, NextResponse } from 'next/server'
import { isMarkdownPreferred, rewritePath } from 'fumadocs-core/negotiation'
import { docsRoute } from '@/lib/shared'

const { rewrite: rewriteDocs } = rewritePath('/{*path}', '/llms.mdx/{*path}.md')

const isReservedPath = (pathname: string): boolean => {
  return (
    pathname.startsWith('/llms') ||
    pathname.startsWith('/og/') ||
    pathname.startsWith('/api/') ||
    pathname === '/api/search' ||
    pathname.startsWith('/api/search/')
  )
}

const isDocsPath = (pathname: string): boolean => {
  return pathname === docsRoute || pathname.startsWith(`${docsRoute}/`)
}

const proxy = (request: NextRequest) => {
  const { pathname } = request.nextUrl
  // files like `/docs/page.md` are served by the rewrites of the Next.js config
  if (
    !isDocsPath(pathname) ||
    !isMarkdownPreferred(request) ||
    /\.(md|txt)$/.test(pathname) ||
    isReservedPath(pathname)
  ) {
    return NextResponse.next()
  }

  const result = pathname === docsRoute ? '/llms.mdx/docs.md' : rewriteDocs(pathname)

  if (result) {
    return NextResponse.rewrite(new URL(result, request.nextUrl), {
      // this URL has two representations, selected by `Accept`
      headers: { Vary: 'Accept' },
    })
  }

  return NextResponse.next()
}

export default proxy
