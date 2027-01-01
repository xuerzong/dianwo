import type { Metadata } from 'next'
import { DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import { source } from '@/lib/source'
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page'
import { notFound } from 'next/navigation'
import { getMDXComponents } from '@/components/mdx'
import { createRelativeLink } from 'fumadocs-ui/mdx'
import { docsRoute, getPageImageUrl, gitConfig } from '@/lib/shared'

const getMarkdownUrl = (url: string): string => {
  if (url === '/' || url === docsRoute) {
    return `${docsRoute}.md`
  }
  return `${url}.md`
}

const Page: React.FC<PageProps<'/docs/[[...slug]]'>> = async (props) => {
  const params = await props.params
  const page = source.getPage(params.slug)
  if (!page) {
    notFound()
  }

  const { body: MDX, toc } = await page.data.load()
  const markdownUrl = getMarkdownUrl(page.url)

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-row gap-2 items-center border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover
          markdownUrl={markdownUrl}
          githubUrl={`${DEFAULT_REPOSITORY_URL}/blob/${gitConfig.branch}/content/docs/${encodeURI(page.path)}`}
        />
      </div>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  )
}

export const generateStaticParams = async () => {
  return source.generateParams()
}

export const generateMetadata = async (
  props: PageProps<'/docs/[[...slug]]'>
): Promise<Metadata> => {
  const params = await props.params
  const page = source.getPage(params.slug)
  if (!page) {
    notFound()
  }

  return {
    title: page.data.title,
    description: page.data.description,
    openGraph: {
      images: getPageImageUrl(page).url,
    },
  }
}

export default Page
