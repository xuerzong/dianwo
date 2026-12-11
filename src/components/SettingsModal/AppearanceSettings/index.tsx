import type React from 'react'
import { useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, Monitor, Moon, Sun } from 'lucide-react'
import { Field } from '@/components/base/Field'
import { Select } from '@/components/base/Select'
import { useApp } from '@/context/AppContext'
import { getSystemFonts } from '@/services/fonts'
import { useTranslate } from '@/services/i18n'
import type { SystemFonts, ThemeMode } from '@/types'
import { cx } from '@/utils'
import s from './index.module.less'

export const AppearanceSettings: React.FC = () => {
  const t = useTranslate()
  const { settings, updateSettings } = useApp()
  const [fonts, setFonts] = useState<SystemFonts | null>(null)
  const [fontsLoading, setFontsLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    setFontsLoading(true)
    getSystemFonts()
      .then((next) => {
        if (!cancelled) setFonts(next)
      })
      .finally(() => {
        if (!cancelled) setFontsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const themeOptions: Array<{
    value: ThemeMode
    label: string
    description: string
    icon: React.ReactNode
  }> = [
    {
      value: 'light',
      label: t('settings.themeLight'),
      description: t('settings.themeLightDesc'),
      icon: <Sun size={18} />,
    },
    {
      value: 'dark',
      label: t('settings.themeDark'),
      description: t('settings.themeDarkDesc'),
      icon: <Moon size={18} />,
    },
    {
      value: 'system',
      label: t('settings.themeSystem'),
      description: t('settings.themeSystemDesc'),
      icon: <Monitor size={18} />,
    },
  ]

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabAppearance')}</h3>
        <p>{t('settings.appearanceDesc')}</p>
      </div>

      <div className={s.ThemeGrid}>
        {themeOptions.map((option) => {
          const active = settings.theme === option.value
          return (
            <button
              key={option.value}
              className={cx(s.ThemeOption, active && s.ThemeActive)}
              onClick={() => updateSettings({ theme: option.value })}
            >
              <span className={s.ThemeIcon}>{option.icon}</span>
              <span className={s.ThemeText}>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </span>
              {active && <CheckCircle2 size={16} className={s.ThemeCheck} />}
            </button>
          )
        })}
      </div>

      <label className={s.CheckRow}>
        <input
          type="checkbox"
          checked={settings.soundEnabled}
          onChange={(event) => updateSettings({ soundEnabled: event.target.checked })}
        />
        <span>
          <strong>{t('settings.soundTitle')}</strong>
          <small>{t('settings.soundDesc')}</small>
        </span>
      </label>

      <div className={s.FontsSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.fonts')}</h4>
          <p>{t('settings.fontsDesc')}</p>
        </div>

        {fontsLoading && (
          <p className={s.LoadingHint}>
            <LoaderCircle size={14} className={s.Spin} />
            {t('settings.fontLoading')}
          </p>
        )}

        <Field
          label={t('settings.fontFamily')}
          hint={t('settings.fontFamilyDesc')}
          htmlFor="font-family-select"
        >
          <Select
            id="font-family-select"
            value={settings.fontFamily}
            onChange={(event) => updateSettings({ fontFamily: event.target.value })}
          >
            <option value="">{t('settings.fontDefault')}</option>
            {(fonts?.all ?? []).map((font) => (
              <option key={font.name} value={font.name}>
                {font.name}
              </option>
            ))}
            {settings.fontFamily &&
              !(fonts?.all ?? []).some((font) => font.name === settings.fontFamily) && (
                <option value={settings.fontFamily}>{settings.fontFamily}</option>
              )}
          </Select>
        </Field>

        <div className={s.FontPreview}>
          <div className={s.FontPreviewLabel}>{t('settings.fontPreview')}</div>
          <p className={s.FontPreviewCn}>{t('settings.fontPreviewCn')}</p>
          <p className={s.FontPreviewEn}>{t('settings.fontPreviewEn')}</p>
        </div>
      </div>
    </section>
  )
}
