'use client'

import type React from 'react'
import { useState } from 'react'
import {
  LuBookOpen,
  LuCheck,
  LuChevronRight,
  LuCopy,
  LuDownload,
  LuFlame,
  LuFolderOpen,
  LuGithub,
  LuHouse,
  LuMinus,
  LuSettings,
} from 'react-icons/lu'
import { Button } from '@dianwo/ui'
import { useReflectiveCard } from '@/hooks/useReflectiveCard'
import ThemeToggle from '@/components/ThemeToggle'
import styles from './page.module.less'

const repositoryUrl = 'https://github.com/xuerzong/dianwo-english'
const downloadUrl = '/download'
const skillInstallCommand = 'npx skills add xuerzong/dianwo-english --skill dianwo -g'

const HomePage: React.FC = () => {
  const windowRef = useReflectiveCard<HTMLDivElement>()
  const [copied, setCopied] = useState(false)

  const copySkillCommand = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(skillInstallCommand)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard access can fail in restricted contexts.
    }
  }

  return (
    <div className={styles.Site}>
      <header className={styles.NavWrap}>
        <nav className={styles.Nav} aria-label="主导航">
          <a href="#top" className={styles.Brand}>
            <img className={styles.BrandMark} src="/logo.svg" alt="" />
            <span>Dianwo 英语</span>
          </a>

          <div className={styles.NavActions}>
            <Button asChild size="sm">
              <a href={downloadUrl}>下载应用</a>
            </Button>
            <ThemeToggle />
          </div>
        </nav>
      </header>

      <main id="top">
        <section className={styles.Hero} aria-label="产品介绍">
          <div className={styles.HeroInner}>
            <h1 className={styles.HeroTitle}>
              <span>为你量身定做的英语学习软件</span>
            </h1>

            <p className={styles.HeroSub}>Dianwo 英语是一款开源的、由 AI 驱动的英语学习软件</p>

            <div className={styles.HeroActions}>
              <Button asChild size="lg">
                <a href={downloadUrl}>
                  <LuDownload />
                  下载应用
                </a>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <a href={repositoryUrl} target="_blank" rel="noreferrer">
                  <LuGithub />
                  GitHub
                </a>
              </Button>
            </div>

            <p className={styles.HeroMeta}>
              支持 macOS（Apple Silicon）与 Windows x64 · 模型与数据保存在本机
            </p>

            <div className={styles.SkillInstall}>
              <span className={styles.SkillLabel}>在 AI Agent 中安装 Dianwo Skill</span>
              <div className={styles.SkillCodeBlock}>
                <pre className={styles.SkillCode}>
                  <code>{skillInstallCommand}</code>
                </pre>
                <button
                  type="button"
                  className={styles.SkillCopy}
                  onClick={() => {
                    copySkillCommand()
                  }}
                  aria-label={copied ? '已复制安装命令' : '复制安装命令'}
                >
                  {copied ? (
                    <LuCheck className={styles.SkillCopyIcon} />
                  ) : (
                    <LuCopy className={styles.SkillCopyIcon} />
                  )}
                  {copied ? '已复制' : '复制'}
                </button>
              </div>
            </div>
          </div>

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
                    <img src="/logo.svg" alt="" />
                    <span>Dianwo 英语</span>
                  </div>

                  <div className={styles.SideItem} data-active>
                    <LuHouse />
                    首页
                  </div>
                  <div className={styles.SideItem}>
                    <LuFolderOpen />
                    集合
                  </div>

                  <div className={styles.SideFooter}>
                    <div className={styles.SideItem}>
                      <LuGithub />
                      GitHub
                    </div>
                    <div className={styles.SideItem}>
                      <LuSettings />
                      设置
                    </div>
                  </div>
                </aside>

                <div className={styles.AppMain}>
                  <div className={styles.HomeStats}>
                    <div className={styles.HomeStatCard}>
                      <span className={styles.HomeStatIcon} data-color="green">
                        <LuFolderOpen />
                      </span>
                      <div className={styles.HomeStatContent}>
                        <span className={styles.HomeStatValue}>6</span>
                        <span className={styles.HomeStatLabel}>集合</span>
                      </div>
                    </div>
                    <div className={styles.HomeStatCard}>
                      <span className={styles.HomeStatIcon} data-color="orange">
                        <LuBookOpen />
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
                        <LuFlame />5 天连胜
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
      </main>

      <footer className={styles.Footer}>
        <div className={styles.FooterInner}>
          <div className={styles.FooterBrand}>
            <img src="/logo.svg" alt="" />
            <span>Dianwo 英语</span>
            <span className={styles.FooterYear}>© 2026</span>
          </div>
          <p>本地运行 · 完全离线 · 支持 macOS（Apple Silicon）与 Windows x64</p>
        </div>
      </footer>
    </div>
  )
}

export default HomePage
