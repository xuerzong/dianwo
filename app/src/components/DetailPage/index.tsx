import type React from 'react'
import { Fragment } from 'react'
import { ArrowLeft, Ellipsis, LoaderCircle } from 'lucide-react'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@dianwo/ui'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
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
  onBack: () => void
  error?: string | null
  actionsDisabled?: boolean
  actions?: DetailPageAction[]
  titleLine?: React.ReactNode
  titleAlign?: 'start' | 'center'
  subtitle?: React.ReactNode
  meta?: React.ReactNode
  heroActions?: React.ReactNode
  heroBordered?: boolean
}

export const DetailPage: React.FC<React.PropsWithChildren<DetailPageProps>> = ({
  loading = false,
  found = true,
  onBack,
  error,
  actionsDisabled = false,
  actions,
  titleLine,
  titleAlign = 'start',
  subtitle,
  meta,
  heroActions,
  heroBordered = false,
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
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft />
          {t('common.back')}
        </Button>
        <p className={s.Error}>{error ?? t('common.unknown')}</p>
      </div>
    )
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft />
          {t('common.back')}
        </Button>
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

      <section className={cx(s.Hero, heroBordered && s.HeroBordered)}>
        <div className={cx(s.TitleLine, titleAlign === 'center' ? s.TitleCenter : s.TitleStart)}>
          {titleLine}
        </div>
        {subtitle}
        {meta && <div className={s.Meta}>{meta}</div>}
        {heroActions && <div className={s.HeroActions}>{heroActions}</div>}
      </section>

      {error && <p className={s.Error}>{error}</p>}

      {children}
    </div>
  )
}
