import type React from 'react'
import { BackButton } from '@/components/BackButton'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/Breadcrumbs'
import s from './index.module.less'

interface TitleBarProps {
  breadcrumbs: BreadcrumbItem[]
  onBack: () => void
  title?: React.ReactNode
  actions?: React.ReactNode
  desktopExtra?: React.ReactNode
}

export const TitleBar: React.FC<TitleBarProps> = ({
  breadcrumbs,
  onBack,
  title,
  actions,
  desktopExtra,
}) => {
  const lastBreadcrumbLabel = breadcrumbs[breadcrumbs.length - 1]?.label
  const resolvedTitle =
    title ?? (typeof lastBreadcrumbLabel === 'string' ? lastBreadcrumbLabel : null)

  return (
    <header className={s.Header}>
      <BackButton className={s.Back} onClick={() => onBack()} />
      <div className={s.Main}>
        <div className={s.Breadcrumbs}>
          <Breadcrumbs items={breadcrumbs} />
          {desktopExtra}
        </div>
        <h1 className={s.MobileTitle}>{resolvedTitle}</h1>
      </div>
      {actions && <div className={s.Actions}>{actions}</div>}
    </header>
  )
}
