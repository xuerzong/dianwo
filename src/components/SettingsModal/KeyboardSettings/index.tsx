import type React from 'react'
import { useMemo } from 'react'
import { Check, Gauge, Palette, Volume2 } from 'lucide-react'
import { Button } from '@/components/base/Button'
import { Select } from '@/components/base/Select'
import {
  DEFAULT_KEYBOARD_COLORS,
  PRESET_KEYBOARD_COLORS,
  THEMES,
  createKeyboardTheme,
} from '@/components/MechanicalKeyboard/constants'
import { MechanicalKeyboard } from '@/components/MechanicalKeyboard'
import { playWensityKeyboardSample } from '@/components/MechanicalKeyboard/useKeyboardSound'
import { useApp } from '@/context/AppContext'
import type { KeyboardColorKey, KeyboardSwitchType, KeyboardThemeName } from '@/lib/keyboard-types'
import { KEYBOARD_THEME_NAMES } from '@/lib/keyboard-types'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

export const KeyboardSettings: React.FC = () => {
  const t = useTranslate()
  const { settings, updateSettings } = useApp()

  const keyboardTheme = useMemo(
    () =>
      settings.keyboardTheme === 'custom'
        ? createKeyboardTheme(settings.keyboardColors)
        : (THEMES[settings.keyboardTheme] ?? THEMES.ocean),
    [settings.keyboardColors, settings.keyboardTheme]
  )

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
    updateSettings({
      keyboardTheme: theme,
      keyboardColors: PRESET_KEYBOARD_COLORS[theme],
    })
  }

  const selectCustomKeyboard = () => {
    if (settings.keyboardTheme === 'custom') return
    updateSettings({
      keyboardTheme: 'custom',
      keyboardColors: PRESET_KEYBOARD_COLORS[settings.keyboardTheme] ?? DEFAULT_KEYBOARD_COLORS,
    })
  }

  const changeKeyboardColor = (key: KeyboardColorKey, value: string) => {
    updateSettings({
      keyboardTheme: 'custom',
      keyboardColors: { ...settings.keyboardColors, [key]: value },
    })
  }

  const playKeyboardSample = () => {
    playWensityKeyboardSample(settings.keyboardVolume, settings.keyboardSwitch).catch(() => {})
  }

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabKeyboard')}</h3>
        <p>{t('settings.keyboardDesc')}</p>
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
              {settings.keyboardTheme === option.name && <Check size={14} />}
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
            {settings.keyboardTheme === 'custom' ? <Check size={14} /> : <Palette size={14} />}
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
            const value = settings.keyboardColors[field.key]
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
          <Button variant="secondary" size="sm" onClick={playKeyboardSample}>
            <Volume2 size={15} />
            {t('settings.keyboardTest')}
          </Button>
        </div>
      </div>

      <div className={s.KeyboardSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.keyboardVolume')}</h4>
          <p>{t('settings.keyboardVolumeDesc')}</p>
        </div>
        <div className={s.RangeRow}>
          <Gauge size={15} />
          <input
            className={s.Range}
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.keyboardVolume * 100)}
            onChange={(event) =>
              updateSettings({
                keyboardVolume: Number(event.target.value) / 100,
              })
            }
          />
          <span className={s.KeyboardVolumeValue}>
            {Math.round(settings.keyboardVolume * 100)}%
          </span>
        </div>
      </div>
    </section>
  )
}
