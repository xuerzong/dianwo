'use client'

import type React from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { SettingsPage } from '@/components/SettingsPage'
import { useTheme } from '@/context/ThemeContext'
import type { ThemeMode } from '@/lib/theme'
import styles from './index.module.less'

interface ThemeOption {
  value: ThemeMode
  label: string
  description: string
  Icon: React.ComponentType<{ className?: string }>
}

const THEME_OPTIONS: ThemeOption[] = [
  {
    value: 'light',
    label: '浅色',
    description: '始终使用浅色外观',
    Icon: Sun,
  },
  {
    value: 'dark',
    label: '深色',
    description: '始终使用深色外观',
    Icon: Moon,
  },
  {
    value: 'system',
    label: '跟随系统',
    description: '跟随系统的浅色 / 深色设置',
    Icon: Monitor,
  },
]

export const AppearanceSettingsView: React.FC = () => {
  const { theme, setTheme } = useTheme()

  return (
    <SettingsPage title="外观" description="选择应用的显示模式。">
      <section className={styles.Section} aria-labelledby="appearance-title">
        <h2 className={styles.SectionTitle} id="appearance-title">
          外观
        </h2>
        <div className={styles.ThemeGrid}>
          {THEME_OPTIONS.map((option) => {
            const Icon = option.Icon
            const active = theme === option.value
            return (
              <button
                key={option.value}
                type="button"
                className={styles.ThemeOption}
                data-active={active ? 'true' : undefined}
                aria-pressed={active}
                onClick={() => setTheme(option.value)}
              >
                <span className={styles.ThemeIcon}>
                  <Icon className={styles.Icon} />
                </span>
                <span className={styles.ThemeText}>
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
              </button>
            )
          })}
        </div>
      </section>
    </SettingsPage>
  )
}
