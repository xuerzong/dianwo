import type React from 'react'
import { Fragment } from 'react'
import { Ellipsis, LoaderCircle } from 'lucide-react'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@dianwo.co/ui'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/Breadcrumbs'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export interface DetailPageAction {
  key: string
  label: React.ReactNode
  icon: React.ReactNode
  onSelect: () => void
  variant?: 'default' | 'danger'
  separatorBefore?: boolean
}

interface DetailPageProps {
  loading?: boolean
  found?: boolean
  breadcrumbs: BreadcrumbItem[]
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
  found = true,
  breadcrumbs,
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

  if (loading) {
    return (
      <div className={s.Loading}>
        <LoaderCircle className={s.Spin} />
      </div>
    )
  }

  if (!found) {
    return (
      <div className={s.Page}>
        <header className={s.Header}>
          <Breadcrumbs items={breadcrumbs} />
        </header>
        <p className={s.Error}>{error ?? t('common.unknown')}</p>
      </div>
    )
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <Breadcrumbs items={breadcrumbs} />
        {actions && actions.length > 0 && (
          <div className={s.HeaderActions}>
            <DropdownMenu>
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
                    <DropdownMenuItem variant={action.variant} onSelect={action.onSelect}>
                      {action.icon}
                      {action.label}
                    </DropdownMenuItem>
                  </Fragment>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </header>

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
