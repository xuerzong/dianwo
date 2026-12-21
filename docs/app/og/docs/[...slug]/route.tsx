import { source } from '@/lib/source'
import { notFound } from 'next/navigation'
import { generateOGImage } from 'fumadocs-ui/og'
import { colors } from '@dianwo.co/constants'
import { appName, getPageImageUrl } from '@/lib/shared'

export const revalidate = false

export const GET = async (
  _req: Request,
  { params }: RouteContext<'/og/docs/[...slug]'>
) => {
  const { slug } = await params
  const page = source.getPage(slug.slice(0, -1))
  if (!page) {
    notFound()
  }

  return generateOGImage({
    title: page.data.title,
    description: page.data.description,
    site: appName,
    primaryColor: colors.blue[600],
    primaryTextColor: colors.blue[400],
  })
}

export const generateStaticParams = () => {
  return source.getPages().map((page) => {
    return {
      lang: page.locale,
      slug: getPageImageUrl(page).segments,
    }
  })
}
