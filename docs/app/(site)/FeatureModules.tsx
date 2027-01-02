import type React from 'react'
import Link from 'next/link'
import { LuChevronRight } from 'react-icons/lu'
import { Button, FolderIcon } from '@dianwo.co/ui'
import { APP_URL } from '@/lib/site'
import styles from './FeatureModules.module.less'

const GRADES = [
  { label: '忘记', className: styles.Again },
  { label: '困难', className: styles.Hard },
  { label: '一般', className: styles.Good },
  { label: '简单', className: styles.Easy },
] as const

const PRACTICE_CHUNKS = [
  { text: 'I like', role: '主语', className: styles.ChunkSubject },
  { text: 'to eat apples', role: '谓语', className: styles.ChunkPredicate },
  { text: 'every day', role: '状语', className: styles.ChunkAdverbial },
] as const

const WORD_SENSES = ['n. 经历；经验', 'v. 经历；体验'] as const

const BANKS = [
  { name: '四级', color: '#3d8bff' },
  { name: '六级', color: '#22c55e' },
  { name: '考研', color: '#14b8a6' },
  { name: '高考', color: '#ef4444' },
  { name: '中考', color: '#a855f7' },
  { name: '雅思', color: '#f97316' },
] as const

const selfHostUrl = 'https://github.com/xuerzong/dianwo#自部署云端同步'

const BRAND_MARK_PATH =
  'M49.912 165V74.12H74.488C83.448 74.12 91 75.8693 97.144 79.368C103.373 82.8667 108.109 88.0293 111.352 94.856C114.595 101.597 116.216 109.832 116.216 119.56C116.216 129.288 114.595 137.523 111.352 144.264C108.109 151.005 103.373 156.168 97.144 159.752C91 163.251 83.448 165 74.488 165H49.912ZM72.952 144.776H75.256C81.0587 144.776 85.4107 142.685 88.312 138.504C91.2133 134.323 92.664 128.008 92.664 119.56C92.664 111.112 91.2133 104.797 88.312 100.616C85.4107 96.4347 81.0587 94.344 75.256 94.344H72.952V144.776ZM127.43 184.2V165H188.87V184.2H127.43Z'

const MODULES = [
  {
    id: 'practice',
    title: '句子学习',
    blurb: '朗读、拆块、翻译，再进入拼写。',
    href: '/docs/practice',
    link: '查看拆块练习',
    external: false,
  },
  {
    id: 'words',
    title: '大模型生成学习资料',
    blurb: '音标、词形、释义、搭配和例句。',
    href: '/docs/words',
    link: '查看单词资料',
    external: false,
  },
  {
    id: 'review',
    title: 'FSRS 复习',
    blurb: '到达复习点后再复习，间隔逐渐拉长。',
    href: '/docs/review',
    link: '查看卡片复习',
    external: false,
  },
  {
    id: 'plugin',
    title: '配套浏览器插件',
    blurb: '划选网页单词，加入集合。',
    href: '/download',
    link: '下载 Chrome 扩展',
    external: false,
  },
  {
    id: 'vocab',
    title: '英语词库',
    blurb: '考试词库，可导出，也可分享。',
    href: `${APP_URL}/resources`,
    link: '浏览公共词库',
    external: true,
  },
  {
    id: 'selfhost',
    title: '自部署后端',
    blurb: '用 Docker 部署，数据自己保管。',
    href: selfHostUrl,
    link: '查看部署说明',
    external: true,
  },
] as const

const Shot: React.FC<{ id: (typeof MODULES)[number]['id'] }> = ({ id }) => {
  if (id === 'practice') {
    return (
      <div className={styles.Panel}>
        <p className={styles.ShotLabel}>英语句子智能分隔</p>
        <p className={styles.Chunks}>
          {PRACTICE_CHUNKS.map((chunk, index) => (
            <span key={chunk.role} className={`${styles.Chunk} ${chunk.className}`}>
              <span className={styles.ChunkText}>
                {chunk.text}
                {index === PRACTICE_CHUNKS.length - 1 ? '.' : null}
              </span>
              <small>{chunk.role}</small>
            </span>
          ))}
        </p>
        <p className={styles.Translation}>我喜欢每天吃苹果。</p>
      </div>
    )
  }

  if (id === 'words') {
    return (
      <div className={styles.Panel}>
        <p className={styles.Word}>experience</p>
        <p className={styles.Phonetic}>/ɪkˈspɪəriəns/</p>
        <div className={styles.Pills}>
          <span>experiences</span>
          <span>experienced</span>
          <span>experiencing</span>
        </div>
        <div className={styles.Senses}>
          {WORD_SENSES.map((sense) => (
            <p key={sense}>{sense}</p>
          ))}
        </div>
      </div>
    )
  }

  if (id === 'review') {
    return (
      <div className={styles.Panel}>
        <p className={styles.ShotLabel}>翻面后评分</p>
        <div className={styles.Grades}>
          {GRADES.map((grade) => (
            <Button
              key={grade.label}
              type="button"
              variant="primary"
              block
              tabIndex={-1}
              className={grade.className}
            >
              {grade.label}
            </Button>
          ))}
        </div>
      </div>
    )
  }

  if (id === 'plugin') {
    return (
      <div className={styles.Panel}>
        <div className={styles.BrowserBar}>dianwo.cc</div>
        <p className={styles.PageText}>
          Learning a language takes{' '}
          <span className={styles.Selected}>
            practice
            <Button
              type="button"
              variant="primary"
              size="sm"
              tabIndex={-1}
              className={styles.PluginIcon}
            >
              <svg className={styles.PluginMark} viewBox="48 72 144 116" aria-hidden="true">
                <path d={BRAND_MARK_PATH} fill="currentColor" />
              </svg>
            </Button>
            <svg
              className={styles.Mouse}
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M19.419 7.419C20.12 7.653 20.612 8.286 20.664 9.024C20.717 9.762 20.32 10.458 19.658 10.789L14.044 13.596C13.849 13.694 13.694 13.849 13.596 14.043L10.789 19.658C10.458 20.32 9.762 20.717 9.024 20.664C8.286 20.612 7.653 20.12 7.419 19.419L2.684 5.214C2.444 4.495 2.631 3.703 3.167 3.167C3.703 2.631 4.495 2.444 5.214 2.684Z"
                fill="currentColor"
              />
            </svg>
          </span>{' '}
          every day.
        </p>
      </div>
    )
  }

  if (id === 'vocab') {
    return (
      <div className={styles.Banks}>
        {BANKS.map((bank) => (
          <FolderIcon
            key={bank.name}
            className={styles.BankFolder}
            color={bank.color}
            label={bank.name}
          />
        ))}
      </div>
    )
  }

  return (
    <div className={styles.Panel}>
      <p className={styles.CodeLine}>$ docker compose up -d</p>
      <div className={styles.Services}>
        <span>api</span>
        <span>postgres</span>
        <span>redis</span>
      </div>
    </div>
  )
}

export const FeatureModules: React.FC = () => {
  return (
    <section className={styles.Section} aria-labelledby="feature-modules-title">
      <div className={styles.Inner}>
        <h2 id="feature-modules-title" className={styles.Title}>
          从句子练习到复习和分享
        </h2>

        <div className={styles.Grid}>
          {MODULES.map((module) => (
            <article key={module.id} className={styles.Card}>
              <figure className={styles.Body}>
                <figcaption>
                  <h3>{module.title}</h3>
                  <p>{module.blurb}</p>
                  {module.external ? (
                    <a href={module.href} target="_blank" rel="noreferrer">
                      {module.link}
                      <LuChevronRight aria-hidden="true" />
                    </a>
                  ) : (
                    <Link href={module.href}>
                      {module.link}
                      <LuChevronRight aria-hidden="true" />
                    </Link>
                  )}
                </figcaption>
                <div className={styles.Shot} aria-hidden="true">
                  <Shot id={module.id} />
                </div>
              </figure>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
