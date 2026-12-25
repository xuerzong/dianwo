'use client'

import type React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import styles from './index.module.less'

interface ResourceBreadcrumbAuthor {
  id: string
  name: string
}

interface ResourceBreadcrumbProps {
  collectionId: string
  collectionName: string | null
  author?: ResourceBreadcrumbAuthor | null
}

export const ResourceBreadcrumb: React.FC<ResourceBreadcrumbProps> = ({
  collectionId,
  collectionName,
  author,
}) => {
  const pathname = usePathname() ?? ''
  const isSettings = pathname.endsWith('/settings')
  const collectionPath = `/resources/${encodeURIComponent(collectionId)}`

  return (
    <div className={styles.Container}>
      <nav className={styles.Breadcrumb} aria-label="面包屑">
        {author ? (
          <Link
            href={
              author.id
                ? `/users/${encodeURIComponent(author.id)}`
                : '/resources'
            }
            className={styles.BreadcrumbLink}
          >
            {author.name}
          </Link>
        ) : (
          <Link href="/resources" className={styles.BreadcrumbLink}>
            资源
          </Link>
        )}
        <ChevronRight className={styles.BreadcrumbSeparator} />
        {isSettings && collectionName ? (
          <>
            <Link href={collectionPath} className={styles.BreadcrumbLink}>
              {collectionName}
            </Link>
            <ChevronRight className={styles.BreadcrumbSeparator} />
            <span className={styles.BreadcrumbCurrent} aria-current="page">
              集合设置
            </span>
          </>
        ) : (
          <span className={styles.BreadcrumbCurrent} aria-current="page">
            {collectionName ?? '集合'}
          </span>
        )}
      </nav>
    </div>
  )
}
