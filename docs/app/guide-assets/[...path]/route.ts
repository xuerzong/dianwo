import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const APP_PUBLIC_DIR = path.join(process.cwd(), '..', 'app', 'public')
const ALLOWED_DIRS = new Set(['fonts', 'audios', 'imgs'])

const CONTENT_TYPES: Record<string, string> = {
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
}

interface GuideAssetRouteProps {
  params: Promise<{
    path: string[]
  }>
}

const resolveAssetPath = (segments: string[]): string | null => {
  if (segments.length < 2 || !ALLOWED_DIRS.has(segments[0] ?? '')) {
    return null
  }
  if (segments.some((segment) => segment === '..' || segment.includes('\\'))) {
    return null
  }
  const resolved = path.resolve(APP_PUBLIC_DIR, ...segments)
  const relative = path.relative(APP_PUBLIC_DIR, resolved)
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return null
  }
  return resolved
}

export const GET = async (_request: Request, { params }: GuideAssetRouteProps) => {
  const { path: segments } = await params
  const filePath = resolveAssetPath(segments)
  if (!filePath) {
    return new NextResponse('Not Found', { status: 404 })
  }

  try {
    const data = await readFile(filePath)
    const contentType = CONTENT_TYPES[path.extname(filePath)] ?? 'application/octet-stream'
    return new NextResponse(data, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    })
  } catch {
    return new NextResponse('Not Found', { status: 404 })
  }
}
