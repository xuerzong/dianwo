import { NextResponse } from 'next/server'
import { fetchLatestReleaseFromGitHub } from '@/services/latestRelease'

export const dynamic = 'force-dynamic'

const handleGet = async (): Promise<NextResponse> => {
  try {
    const release = await fetchLatestReleaseFromGitHub()
    return NextResponse.json(release)
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : '读取版本信息失败',
      },
      { status: 502 }
    )
  }
}

export const GET = handleGet
