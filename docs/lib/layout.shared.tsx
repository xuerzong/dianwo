import type React from 'react'
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'
import { DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import { SITE_URL } from './site'
import { appName } from './shared'

const BrandTitle: React.FC = () => {
  return (
    <span className="docsBrand">
      <img src="/logo.svg" alt="" />
      <span>{appName}</span>
    </span>
  )
}

export const baseOptions = (): BaseLayoutProps => {
  return {
    nav: {
      title: <BrandTitle />,
      url: SITE_URL,
    },
    githubUrl: DEFAULT_REPOSITORY_URL,
  }
}
