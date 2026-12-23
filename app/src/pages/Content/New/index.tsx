import type React from 'react'
import { AlertCircle } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useParams, useSearchParams } from 'react-router-dom'
import { ApiError, contentsApi } from '@/api/client'
import { Button, Spinner } from '@dianwo.co/ui'
import type { BreadcrumbItem } from '@/components/Breadcrumbs'
import { TitleBar } from '@/components/TitleBar'
import { useGoBack } from '@/hooks/useGoBack'
import { useTranslate } from '@/services/i18n'
import type { ContentKind } from '@/types'
import SentenceEditor from './components/SentenceEditor'
import WordCreateEditor from './components/WordCreate'
import WordEditor from './components/WordEditor'
import s from './index.module.less'

const isContentKind = (value: string | null): value is ContentKind => {
  return value === 'sentence' || value === 'word' || value === 'phrase'
}

const ContentNewPage: React.FC = () => {
  const t = useTranslate()
  const goBack = useGoBack('/collections')
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const isEditing = id !== undefined
  const contentId = id ?? ''

  const contentQuery = useQuery({
    queryKey: ['content', contentId],
    queryFn: () => contentsApi.get(contentId),
    enabled: isEditing && Boolean(contentId),
    retry: false,
  })

  if (isEditing) {
    const loading = contentQuery.isLoading
    let loadError: string | null = null
    if (!contentId) {
      loadError = t('practice.notFound')
    } else if (contentQuery.isError) {
      if (contentQuery.error instanceof ApiError) {
        loadError = contentQuery.error.message
      } else {
        const message =
          contentQuery.error instanceof Error ? contentQuery.error.message : t('common.unknown')
        loadError = t('library.loadFailed', { message })
      }
    }
    const breadcrumbs: BreadcrumbItem[] = [
      { label: t('collections.title'), to: '/collections' },
      { label: t('common.edit') },
    ]

    if (loading) {
      return (
        <div className={s.Page}>
          <TitleBar breadcrumbs={breadcrumbs} onBack={() => goBack()} />
          <div className={s.Loading}>
            <Spinner className={s.Spin} />
            <span>{t('common.loading')}</span>
          </div>
        </div>
      )
    }

    if (loadError || !contentQuery.data) {
      return (
        <div className={s.Page}>
          <TitleBar breadcrumbs={breadcrumbs} onBack={() => goBack()} />
          <div className={s.Card}>
            <div className={s.LoadError}>
              <AlertCircle />
              <p>{loadError ?? t('common.unknown')}</p>
              <Button variant="ghost" onClick={() => goBack()}>
                {t('common.back')}
              </Button>
            </div>
          </div>
        </div>
      )
    }

    if (contentQuery.data.kind === 'sentence') {
      return <SentenceEditor />
    }
    return <WordEditor />
  }

  const kindParam = searchParams.get('kind')
  const kind: ContentKind = isContentKind(kindParam) ? kindParam : 'sentence'
  if (kind === 'sentence') {
    return <SentenceEditor />
  }
  return <WordCreateEditor />
}

export default ContentNewPage
