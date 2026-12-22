import type React from 'react'
import { Fragment, useState } from 'react'
import { Ellipsis } from 'lucide-react'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Spinner,
} from '@dianwo.co/ui'
import { BackButton } from '@/components/BackButton'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/Breadcrumbs'
import { useGoBack } from '@/hooks/useGoBack'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export interface DetailPageAction {
  key: string
  label: React.ReactNode
  icon: React.ReactNode
  onSelect: (close: () => void) => void
  variant?: 'default' | 'danger'
  separatorBefore?: boolean
  keepOpen?: boolean
  loading?: boolean
}

interface DetailPageProps {
  loading?: boolean
  contentLoading?: boolean
  found?: boolean
  breadcrumbs: BreadcrumbItem[]
  mobileTitle?: React.ReactNode
  backFallback?: string
  error?: string | null
  actionsDisabled?: boolean
  actions?: DetailPageAction[]
  titleLine?: React.ReactNode
  subtitle?: React.ReactNode
  meta?: React.ReactNode
  heroActions?: React.ReactNode
}

export const DetailPage: React.FC<React.PropsWithChildren<DetailPageProps>> = ({
  loading = false,
  contentLoading = false,
  found = true,
  breadcrumbs,
  mobileTitle,
  backFallback = '/',
  error,
  actionsDisabled = false,
  actions,
  titleLine,
  subtitle,
  meta,
  heroActions,
  children,
}) => {
  const t = useTranslate()
  const goBack = useGoBack(backFallback)
  const [actionsOpen, setActionsOpen] = useState(false)
  const lastBreadcrumbLabel = breadcrumbs[breadcrumbs.length - 1]?.label
  const resolvedMobileTitle =
    mobileTitle ?? (typeof lastBreadcrumbLabel === 'string' ? lastBreadcrumbLabel : null)

  if (loading) {
    return (
      <div className={s.Loading}>
        <Spinner className={s.Spin} />
      </div>
    )
  }

  const header = (
    <header className={s.Header}>
      <BackButton className={s.Back} onClick={goBack} />
      <div className={s.HeaderMain}>
        <div className={s.DesktopBreadcrumbs}>
          <Breadcrumbs items={breadcrumbs} />
        </div>
        <h1 className={s.MobileTitle}>{resolvedMobileTitle}</h1>
      </div>
      {actions && actions.length > 0 && (
        <div className={s.HeaderActions}>
          <DropdownMenu open={actionsOpen} onOpenChange={setActionsOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                icon
                size="sm"
                aria-label={t('common.more')}
                disabled={actionsDisabled}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {actions.map((action) => (
                <Fragment key={action.key}>
                  {action.separatorBefore && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    variant={action.variant}
                    disabled={action.loading}
                    onSelect={(event) => {
                      if (action.keepOpen) {
                        event.preventDefault()
                      }
                      action.onSelect(() => setActionsOpen(false))
                    }}
                  >
                    {action.loading ? <Spinner /> : action.icon}
                    {action.label}
                  </DropdownMenuItem>
                </Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </header>
  )

  if (!found) {
    return (
      <div className={s.Page}>
        {header}
        <p className={s.Error}>{error ?? t('common.unknown')}</p>
      </div>
    )
  }

  if (contentLoading) {
    return (
      <div className={s.Page}>
        {header}
        <div className={s.Loading}>
          <Spinner className={s.Spin} />
        </div>
      </div>
    )
  }

  return (
    <div className={s.Page}>
      {header}

      <section className={s.Hero}>
        <div className={s.TitleLine}>{titleLine}</div>
        {subtitle}
        {meta && <div className={s.Meta}>{meta}</div>}
        {heroActions && <div className={s.HeroActions}>{heroActions}</div>}
      </section>

      {error && <p className={s.Error}>{error}</p>}

      {children}
    </div>
  )
}
