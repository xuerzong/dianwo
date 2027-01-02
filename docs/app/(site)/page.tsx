'use client'

import type React from 'react'
import { useState } from 'react'
import copy from 'copy-to-clipboard'
import { LuCheck, LuChevronRight, LuCopy, LuMinus } from 'react-icons/lu'
import { FaAndroid, FaApple, FaBook, FaChrome, FaFire, FaFolder, FaWindows } from 'react-icons/fa6'
import { FolderIcon, HouseIcon, SettingsAltIcon } from '@coolicons/react/fill'
import { BrandLogo, Button, GithubIcon } from '@dianwo.co/ui'
import { Claude, Codex, Grok, Qwen, WorkBuddy } from '@lobehub/icons'
import { useReflectiveCard } from '@/hooks/useReflectiveCard'
import DownloadButton from '@/components/DownloadButton'
import { SITE_URL, repositoryUrl } from '@/lib/site'
import { FeatureModules } from './FeatureModules'
import styles from './page.module.less'

const skillUrl = `${SITE_URL}/SKILL.md`

const DoubaoWorkIcon: React.FC<{ size?: number | string }> = ({ size = 48 }) => (
  <img
    src="/doubaowork-logo.webp"
    alt=""
    width={typeof size === 'number' ? size : undefined}
    height={typeof size === 'number' ? size : undefined}
    style={{ width: size, height: size, display: 'block' }}
  />
)

const AGENTS: ReadonlyArray<{
  name: string
  Icon: React.FC<{ size?: number | string }>
}> = [
  { name: 'WorkBuddy', Icon: WorkBuddy.Color },
  { name: '千问办公', Icon: Qwen.Color },
  { name: '豆包办公', Icon: DoubaoWorkIcon },
  { name: 'Codex', Icon: Codex.Color },
  { name: 'Claude', Icon: Claude.Color },
  { name: 'Grok Build', Icon: Grok },
]

const AGENT_TRACK = [...AGENTS, ...AGENTS]

const Page: React.FC = () => {
  const windowRef = useReflectiveCard<HTMLDivElement>()
  const [skillCopied, setSkillCopied] = useState(false)

  const handleCopySkill = () => {
    copy(skillUrl)
    setSkillCopied(true)
    window.setTimeout(() => {
      setSkillCopied(false)
    }, 1500)
  }

  return (
    <div className={styles.Site}>
      <main id="top">
        <section className={styles.Hero} aria-label="产品介绍">
          <div className={styles.HeroGrid}>
            <div className={styles.HeroInner}>
              <h1 className={styles.HeroTitle}>
                <span>
                  <span className={styles.HeroTitleAccent}>Dianwo</span>一下，英语轻松拿下
                </span>
              </h1>

              <p className={styles.HeroSub}>Dianwo 英语是一款开源的、由 AI 驱动的英语学习软件</p>

              <div className={styles.HeroActions}>
                <DownloadButton />
                <Button asChild variant="secondary" size="lg">
                  <a href={repositoryUrl} target="_blank" rel="noreferrer">
                    <GithubIcon />
                    GitHub
                  </a>
                </Button>
              </div>

              <div className={styles.HeroPlatforms} aria-label="支持的平台">
                <span className={styles.HeroPlatform} title="macOS（Apple Silicon）">
                  <FaApple aria-hidden="true" />
                  <span>macOS</span>
                </span>
                <span className={styles.HeroPlatform} title="Windows x64">
                  <FaWindows aria-hidden="true" />
                  <span>Windows</span>
                </span>
                <span className={styles.HeroPlatform} title="Android（arm64）">
                  <FaAndroid aria-hidden="true" />
                  <span>Android</span>
                </span>
                <span className={styles.HeroPlatform} title="Chrome 扩展">
                  <FaChrome aria-hidden="true" />
                  <span>Chrome</span>
                </span>
              </div>

              <div className={styles.HeroSkill}>
                <div className={styles.CodeBlock}>
                  <div className={styles.CodeBlockHead}>
                    <span className={styles.CodeBlockDots} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className={styles.CodeBlockName}>SKILL.md</span>
                  </div>
                  <div className={styles.CodeBlockBody}>
                    <code className={styles.CodeBlockUrl}>{skillUrl}</code>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className={styles.CopyButton}
                      onClick={() => handleCopySkill()}
                    >
                      {skillCopied ? <LuCheck /> : <LuCopy />}
                      {skillCopied ? '已复制' : '复制'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.AgentMarquee} aria-label="Agent">
          <div className={styles.AgentViewport}>
            <div className={styles.AgentTrack}>
              {[0, 1].map((copy) => (
                <div key={copy} className={styles.AgentGroup} aria-hidden={copy === 1}>
                  {AGENT_TRACK.map((agent, index) => {
                    const Icon = agent.Icon
                    return (
                      <div key={`${copy}-${agent.name}-${index}`} className={styles.AgentItem}>
                        <span className={styles.AgentIcon}>
                          <Icon size={48} />
                        </span>
                        <span>{agent.name}</span>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.HeroStageSection}>
          <div className={styles.HeroStage} aria-label="Dianwo 英语应用界面示意">
            <div ref={windowRef} className={styles.AppWindow}>
                <div className={styles.WindowBar}>
                  <span className={styles.WindowDots} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className={styles.WindowTitle}>Dianwo 英语</span>
                  <span className={styles.WindowTag}>离线</span>
                </div>

                <div className={styles.WindowBody}>
                  <aside className={styles.AppSidebar} aria-hidden="true">
                    <div className={styles.AppBrand}>
                      <BrandLogo className={styles.AppBrandLogo} />
                    </div>

                    <div className={styles.SideItem} data-active>
                      <HouseIcon />
                      首页
                    </div>
                    <div className={styles.SideItem}>
                      <FolderIcon />
                      集合
                    </div>

                    <div className={styles.SideFooter}>
                      <div className={styles.SideItem}>
                        <GithubIcon />
                        GitHub
                      </div>
                      <div className={styles.SideItem}>
                        <SettingsAltIcon />
                        设置
                      </div>
                    </div>
                  </aside>

                  <div className={styles.AppMain}>
                    <div className={styles.HomeStats}>
                      <div className={styles.HomeStatCard}>
                        <span className={styles.HomeStatIcon} data-color="green">
                          <FaFolder />
                        </span>
                        <div className={styles.HomeStatContent}>
                          <span className={styles.HomeStatValue}>6</span>
                          <span className={styles.HomeStatLabel}>集合</span>
                        </div>
                      </div>
                      <div className={styles.HomeStatCard}>
                        <span className={styles.HomeStatIcon} data-color="orange">
                          <FaBook />
                        </span>
                        <div className={styles.HomeStatContent}>
                          <span className={styles.HomeStatValue}>12</span>
                          <div className={styles.HomeStatCaption}>
                            <span className={styles.HomeStatLabel}>今日复习</span>
                            <span className={styles.HomeStatHint}>待复习 18 · 新学 4</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className={styles.HomeStreak}>
                      <div className={styles.HomeStreakHead}>
                        <span className={styles.HomeStreakTitle}>
                          <FaFire />5 天连胜
                        </span>
                        <LuChevronRight className={styles.HomeStreakArrow} />
                      </div>

                      <div className={styles.HomeStreakDays}>
                        {['一', '二', '三', '四', '五', '六', '日'].map((day, index) => {
                          const status = index < 5 ? 'success' : index === 5 ? 'none' : 'pending'
                          return (
                            <div key={day} className={styles.HomeStreakDay}>
                              <span>{day}</span>
                              <span className={styles.HomeStreakStatus} data-status={status}>
                                {status === 'success' && <LuCheck strokeWidth={4} />}
                                {status === 'none' && <LuMinus strokeWidth={4} />}
                              </span>
                            </div>
                          )
                        })}
                      </div>

                      <Button block size="sm" tabIndex={-1} className={styles.HomeStartButton}>
                        开始学习
                      </Button>
                    </div>
                  </div>
                </div>
                <div className={styles.AppWindowSheen} aria-hidden="true" />
              </div>
            </div>
        </section>

        <FeatureModules />

        <section className={styles.Closing} aria-label="开始使用">
          <div className={styles.ClosingInner}>
            <p className={styles.ClosingFree}>免费</p>
            <h2 className={styles.ClosingTitle}>欢迎使用，喜欢的话点一个 Star</h2>
            <div className={styles.ClosingActions}>
              <DownloadButton />
              <Button asChild variant="secondary" size="lg">
                <a href={repositoryUrl} target="_blank" rel="noreferrer">
                  <GithubIcon />
                  GitHub
                </a>
              </Button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

export default Page
