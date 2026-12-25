'use client'

import type React from 'react'
import Link from 'next/link'
import {
  LuCheck,
  LuChevronRight,
  LuDownload,
  LuMinus,
} from 'react-icons/lu'
import { FaBook, FaFire, FaFolder } from 'react-icons/fa6'
import { FolderIcon, HouseIcon, SettingsAltIcon } from '@coolicons/react/fill'
import { Button, GithubIcon } from '@dianwo.co/ui'
import { useReflectiveCard } from '@/hooks/useReflectiveCard'
import BrandLogo from '@/components/BrandLogo'
import styles from './page.module.less'

const repositoryUrl = 'https://github.com/xuerzong/dianwo-english'
const downloadUrl = '/download'

const Page: React.FC = () => {
  const windowRef = useReflectiveCard<HTMLDivElement>()

  return (
    <div className={styles.Site}>
      <main id="top">
        <section className={styles.Hero} aria-label="产品介绍">
          <div className={styles.HeroInner}>
            <h1 className={styles.HeroTitle}>
              <span>为你量身定做的英语学习软件</span>
            </h1>

            <p className={styles.HeroSub}>Dianwo 英语是一款开源的、由 AI 驱动的英语学习软件</p>

            <div className={styles.HeroActions}>
              <Button asChild size="lg">
                <Link href={downloadUrl}>
                  <LuDownload />
                  下载应用
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <a href={repositoryUrl} target="_blank" rel="noreferrer">
                  <GithubIcon />
                  GitHub
                </a>
              </Button>
            </div>

            <p className={styles.HeroMeta}>
              支持 macOS（Apple Silicon）与 Windows x64 · 模型与数据保存在本机
            </p>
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
      </main>
    </div>
  )
}

export default Page
