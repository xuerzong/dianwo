import type React from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

export interface BreadcrumbItem {
  label: React.ReactNode
  to?: string
  state?: unknown
  prefix?: React.ReactNode
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[]
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items }) => {
  const t = useTranslate()

  return (
    <nav className={s.Nav} aria-label={t('nav.breadcrumb')}>
      <ol className={s.List}>
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          const title = typeof item.label === 'string' ? item.label : undefined
          const content = (
            <>
              {item.prefix}
              <span className={s.Label}>{item.label}</span>
            </>
          )

          return (
            <li key={`${index}-${item.to ?? ''}`} className={s.Item}>
              {index > 0 && <ChevronRight className={s.Separator} aria-hidden="true" />}
              {item.to !== undefined && !isLast ? (
                <Link className={s.Link} to={item.to} state={item.state} title={title}>
                  {content}
                </Link>
              ) : (
                <span
                  className={cx(isLast ? s.Current : s.Static)}
                  title={title}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {content}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
