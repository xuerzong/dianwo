import type React from 'react'
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'
import { SITE_URL } from './site'
import { appName, gitConfig } from './shared'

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
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  }
}
