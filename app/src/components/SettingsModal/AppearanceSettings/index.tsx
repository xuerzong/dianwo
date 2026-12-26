import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { CommandSelect, Field, Spinner } from '@dianwo.co/ui'
import { useApp } from '@/context/AppContext'
import { buildFontStack, getSystemFonts, loadUserFontAlias } from '@/services/fonts'
import { useTranslate } from '@/services/i18n'
import type { SystemFont, SystemFonts, ThemeMode } from '@/types'
import { cx } from '@/utils'
import s from './index.module.less'

const DEFAULT_FONT_VALUE = '__default__'

const FontOptionLabel: React.FC<{ font: SystemFont }> = ({ font }) => {
  const [stack, setStack] = useState(() => buildFontStack(font.name, font.aliases))
  const labelRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!font.userInstalled) {
      return
    }
    const node = labelRef.current
    if (!node) {
      return
    }
    let cancelled = false
    const load = () => {
      loadUserFontAlias(font)
        .then((alias) => {
          if (!cancelled && alias) {
            setStack(buildFontStack(font.name, font.aliases, alias))
          }
        })
        .catch(() => {})
    }
    if (typeof IntersectionObserver === 'undefined') {
      load()
      return () => {
        cancelled = true
      }
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect()
        load()
      }
    })
    observer.observe(node)
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [font])

  return (
    <span ref={labelRef} style={{ fontFamily: stack }}>
      {font.name}
    </span>
  )
}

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
        if (!cancelled) {
          setFonts(next)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setFontsLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const fontsList = fonts?.all ?? []
  const hasSelectedFont = fontsList.some((font) => font.name === settings.fontFamily)
  const fontOptions = [
    { value: DEFAULT_FONT_VALUE, label: t('settings.fontDefault') },
    ...fontsList.map((font) => ({
      value: font.name,
      label: <FontOptionLabel font={font} />,
      keywords: [font.name, ...font.aliases],
    })),
    ...(settings.fontFamily && !hasSelectedFont
      ? [
          {
            value: settings.fontFamily,
            label: (
              <span style={{ fontFamily: buildFontStack(settings.fontFamily) }}>
                {settings.fontFamily}
              </span>
            ),
          },
        ]
      : []),
  ]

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
      icon: <Sun />,
    },
    {
      value: 'dark',
      label: t('settings.themeDark'),
      description: t('settings.themeDarkDesc'),
      icon: <Moon />,
    },
    {
      value: 'system',
      label: t('settings.themeSystem'),
      description: t('settings.themeSystemDesc'),
      icon: <Monitor />,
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
              </span>
            </button>
          )
        })}
      </div>

      <div className={s.FontsSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.fonts')}</h4>
          <p>{t('settings.fontsDesc')}</p>
        </div>

        {fontsLoading && (
          <p className={s.LoadingHint}>
            <Spinner className={s.Spin} />
            {t('settings.fontLoading')}
          </p>
        )}

        <Field
          label={t('settings.fontFamily')}
          hint={t('settings.fontFamilyDesc')}
          htmlFor="font-family-select"
        >
          <CommandSelect
            id="font-family-select"
            value={settings.fontFamily || DEFAULT_FONT_VALUE}
            options={fontOptions}
            ariaLabel={t('settings.fontFamily')}
            onValueChange={(next) =>
              updateSettings({ fontFamily: next === DEFAULT_FONT_VALUE ? '' : next })
            }
          />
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
