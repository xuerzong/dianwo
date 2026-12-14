import * as path from 'node:path'
import { defineConfig } from '@rspress/core'
import { pluginLess } from '@rsbuild/plugin-less'

const repositoryUrl = 'https://github.com/xuerzong/dianwo-english'
const releasesUrl = `${repositoryUrl}/releases/latest`

export default defineConfig({
  root: path.join(__dirname, 'docs'),
  lang: 'zh',
  title: 'Dianwo 英语',
  description: '本地运行的英语句子拆块练习桌面应用',
  icon: '/favicon.svg',
  logoText: 'Dianwo',
  globalStyles: path.join(__dirname, 'styles/index.css'),
  builderConfig: {
    plugins: [pluginLess()],
  },
  themeConfig: {
    nav: [
      {
        text: '下载',
        link: releasesUrl,
      },
    ],
    socialLinks: [
      {
        icon: 'github',
        mode: 'link',
        content: repositoryUrl,
      },
    ],
  },
})
