import type React from 'react'
import { useMemo, useState } from 'react'
import { Check, Palette } from 'lucide-react'
import { Button, Select, Switch } from '@dianwo.co/ui'
import {
  DEFAULT_KEYBOARD_COLORS,
  PRESET_KEYBOARD_COLORS,
  THEMES,
  createKeyboardTheme,
} from '@/components/MechanicalKeyboard/constants'
import { MechanicalKeyboard } from '@/components/MechanicalKeyboard'
import { playWensityKeyboardSample } from '@/components/MechanicalKeyboard/useKeyboardSound'
import { PlayIcon } from '@/components/PlayIcon'
import { useApp } from '@/context/AppContext'
import type { KeyboardColorKey, KeyboardSwitchType, KeyboardThemeName } from '@/lib/keyboard-types'
import { KEYBOARD_THEME_NAMES } from '@/lib/keyboard-types'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

export const KeyboardSettings: React.FC = () => {
  const t = useTranslate()
  const { settings, updateSettings } = useApp()
  const [samplePlaying, setSamplePlaying] = useState(false)

  const keyboardTheme = useMemo(
    () =>
      settings.keyboardTheme === 'custom'
        ? createKeyboardTheme(settings.keyboardColors)
        : (THEMES[settings.keyboardTheme] ?? THEMES.ocean),
    [settings.keyboardColors, settings.keyboardTheme]
  )

  const activeKeyboardColors =
    settings.keyboardTheme === 'custom'
      ? settings.keyboardColors
      : (PRESET_KEYBOARD_COLORS[settings.keyboardTheme] ?? DEFAULT_KEYBOARD_COLORS)

  const keyboardThemeOptions = KEYBOARD_THEME_NAMES.map((name) => ({
    name,
    label: THEMES[name].label,
    colors: PRESET_KEYBOARD_COLORS[name],
  }))

  const keyboardColorFields: Array<{
    key: KeyboardColorKey
    label: string
    description: string
  }> = [
    {
      key: 'accent',
      label: t('settings.keyboardColorAccent'),
      description: t('settings.keyboardColorAccentDesc'),
    },
    {
      key: 'modifier',
      label: t('settings.keyboardColorModifier'),
      description: t('settings.keyboardColorModifierDesc'),
    },
    {
      key: 'keycap',
      label: t('settings.keyboardColorKeycap'),
      description: t('settings.keyboardColorKeycapDesc'),
    },
    {
      key: 'case',
      label: t('settings.keyboardColorCase'),
      description: t('settings.keyboardColorCaseDesc'),
    },
    {
      key: 'led',
      label: t('settings.keyboardColorLed'),
      description: t('settings.keyboardColorLedDesc'),
    },
  ]

  const selectKeyboardTheme = (theme: KeyboardThemeName) => {
    updateSettings({ keyboardTheme: theme })
  }

  const selectCustomKeyboard = () => {
    if (settings.keyboardTheme === 'custom') {
      return
    }
    updateSettings({ keyboardTheme: 'custom' })
  }

  const changeKeyboardColor = (key: KeyboardColorKey, value: string) => {
    updateSettings({
      keyboardTheme: 'custom',
      keyboardColors: { ...activeKeyboardColors, [key]: value },
    })
  }

  const playKeyboardSample = async () => {
    if (samplePlaying) {
      return
    }
    setSamplePlaying(true)
    try {
      await playWensityKeyboardSample(settings.keyboardVolume, settings.keyboardSwitch)
    } catch {
      // Ignore preview playback failures.
    } finally {
      setSamplePlaying(false)
    }
  }

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabKeyboard')}</h3>
        <p>{t('settings.keyboardDesc')}</p>
      </div>

      <div className={s.KeyboardToggleRow}>
        <div className={s.KeyboardToggleText}>
          <h4>{t('settings.keyboardShow')}</h4>
          <p>{t('settings.keyboardShowDesc')}</p>
        </div>
        <Switch
          checked={settings.showKeyboard}
          aria-label={t('settings.keyboardShow')}
          onCheckedChange={(checked) => updateSettings({ showKeyboard: checked })}
        />
      </div>

      <div className={s.KeyboardPreview}>
        <MechanicalKeyboard
          disabled
          enableHaptics={false}
          enableSound={false}
          physicalKeysEnabled={false}
          theme={keyboardTheme}
        />
      </div>

      <div className={s.KeyboardSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.keyboardPresets')}</h4>
          <p>{t('settings.keyboardPresetsDesc')}</p>
        </div>
        <div className={s.KeyboardSwatches}>
          {keyboardThemeOptions.map((option) => (
            <button
              key={option.name}
              type="button"
              title={option.label}
              aria-label={option.label}
              className={cx(
                s.KeyboardSwatch,
                settings.keyboardTheme === option.name && s.KeyboardSwatchActive
              )}
              style={{
                background: `linear-gradient(135deg, ${option.colors.accent} 0 34%, ${option.colors.keycap} 34% 67%, ${option.colors.case} 67% 100%)`,
              }}
              onClick={() => selectKeyboardTheme(option.name)}
            >
              {settings.keyboardTheme === option.name && <Check />}
            </button>
          ))}
          <button
            type="button"
            title={t('settings.keyboardCustom')}
            aria-label={t('settings.keyboardCustom')}
            className={cx(
              s.KeyboardSwatch,
              s.KeyboardSwatchCustom,
              settings.keyboardTheme === 'custom' && s.KeyboardSwatchActive
            )}
            style={
              settings.keyboardTheme === 'custom'
                ? {
                    background: `linear-gradient(135deg, ${settings.keyboardColors.accent} 0 34%, ${settings.keyboardColors.keycap} 34% 67%, ${settings.keyboardColors.case} 67% 100%)`,
                  }
                : undefined
            }
            onClick={selectCustomKeyboard}
          >
            {settings.keyboardTheme === 'custom' ? <Check /> : <Palette />}
          </button>
        </div>
      </div>

      <div className={s.KeyboardSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.keyboardColors')}</h4>
          <p>{t('settings.keyboardColorsDesc')}</p>
        </div>
        <div className={s.KeyboardColorList}>
          {keyboardColorFields.map((field) => {
            const value = activeKeyboardColors[field.key]
            return (
              <label key={field.key} className={s.KeyboardColorItem}>
                <span className={s.KeyboardColorText}>
                  <span className={s.KeyboardColorTitle}>{field.label}</span>
                  <span className={s.KeyboardColorDescription}>{field.description}</span>
                </span>
                <span className={s.KeyboardColorControl}>
                  <span className={s.KeyboardColorChip} style={{ backgroundColor: value }} />
                  <span className={s.KeyboardColorValue}>{value.toUpperCase()}</span>
                  <input
                    type="color"
                    aria-label={field.label}
                    className={s.KeyboardColorInput}
                    value={value}
                    onChange={(event) => changeKeyboardColor(field.key, event.target.value)}
                  />
                </span>
              </label>
            )
          })}
        </div>
      </div>

      <div className={s.KeyboardSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.keyboardSwitch')}</h4>
          <p>{t('settings.keyboardSwitchDesc')}</p>
        </div>
        <div className={s.KeyboardSwitchRow}>
          <Select
            className={s.KeyboardSwitchSelect}
            value={settings.keyboardSwitch}
            onChange={(event) => {
              const value = event.target.value as KeyboardSwitchType
              updateSettings({ keyboardSwitch: value })
              playWensityKeyboardSample(settings.keyboardVolume, value).catch(() => {})
            }}
          >
            <option value="linear">{t('settings.switchLinear')}</option>
            <option value="tactile">{t('settings.switchTactile')}</option>
            <option value="clicky">{t('settings.switchClicky')}</option>
          </Select>
          <Button
            variant="secondary"
            size="md"
            aria-busy={samplePlaying}
            onClick={() => playKeyboardSample()}
          >
            <PlayIcon playing={samplePlaying} />
            {t('settings.keyboardTest')}
          </Button>
        </div>
      </div>
    </section>
  )
}
