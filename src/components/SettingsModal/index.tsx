import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  DownloadCloud,
  Gauge,
  Keyboard as KeyboardIcon,
  LoaderCircle,
  Monitor,
  Moon,
  Palette,
  RotateCw,
  Sun,
  Volume2,
  Waypoints,
  X,
} from 'lucide-react'
import { Dialog } from 'radix-ui'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { Field } from '@/components/base/Field'
import { Input } from '@/components/base/Input'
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
import { usePronunciation } from '@/hooks/usePronunciation'
import type { KeyboardColorKey, KeyboardSwitchType, KeyboardThemeName } from '@/lib/keyboard-types'
import { KEYBOARD_THEME_NAMES } from '@/lib/keyboard-types'
import { getSystemFonts } from '@/services/fonts'
import { useTranslate, voiceLabel } from '@/services/i18n'
import type { DownloadStatus, SettingsTab, SystemFonts, ThemeMode } from '@/types'
import { cx, formatBytes, formatPercent } from '@/utils'
import s from './index.module.less'

interface SettingsModalProps {
  open: boolean
  tab: SettingsTab
  onTabChange: (tab: SettingsTab) => void
  onClose: () => void
}

type Precision = 'int8' | 'full' | 'fp16'

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  tab,
  onTabChange,
  onClose,
}) => {
  const t = useTranslate()
  const { models, modelsError, modelsLoading, refreshAll, settings, updateSettings, voices } =
    useApp()

  const [precision, setPrecision] = useState<Precision>('int8')
  const [mirror, setMirror] = useState(false)
  const [downloadStatus, setDownloadStatus] = useState<DownloadStatus | null>(null)
  const [starting, setStarting] = useState<'kokoro' | 'stanza' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [fonts, setFonts] = useState<SystemFonts | null>(null)
  const [fontsLoading, setFontsLoading] = useState(false)

  const {
    play,
    loading: testing,
    error: testError,
  } = usePronunciation({
    voice: settings.voice,
    speed: settings.speed,
  })

  const stanzaReady = models?.stanza.available ?? false
  const kokoroReady = models?.kokoro.available ?? false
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
  const running = downloadStatus?.status === 'running'
  const runningKind = running ? downloadStatus?.kind : null
  const downloadPercent = downloadStatus?.percent

  useEffect(() => {
    if (!open) return
    document.body.dataset.modalOpen = 'true'
    return () => {
      delete document.body.dataset.modalOpen
    }
  }, [open])

  useEffect(() => {
    if (models?.kokoro.precision) {
      const value = models.kokoro.precision
      if (value === 'int8' || value === 'full' || value === 'fp16') {
        setPrecision(value)
      }
    }
  }, [models?.kokoro.precision])

  useEffect(() => {
    if (!open || tab !== 'appearance' || fonts) return
    setFontsLoading(true)
    getSystemFonts()
      .then((next) => setFonts(next))
      .finally(() => setFontsLoading(false))
  }, [fonts, open, tab])

  useEffect(() => {
    if (!open || tab !== 'models') return
    api
      .downloadStatus()
      .then((status) => {
        if (status.status === 'running') setDownloadStatus(status)
      })
      .catch(() => {
        // Status failures are non-fatal; the buttons still work.
      })
  }, [open, tab])

  useEffect(() => {
    if (downloadStatus?.status !== 'running') return
    const timer = window.setInterval(() => {
      api
        .downloadStatus()
        .then((next) => {
          setDownloadStatus(next)
          if (next.status !== 'running') refreshAll()
        })
        .catch((error) => {
          setActionError(
            error instanceof ApiError
              ? error.message
              : t('models.loadFailed', {
                  message: error instanceof Error ? error.message : t('common.unknown'),
                })
          )
        })
    }, 700)
    return () => window.clearInterval(timer)
  }, [downloadStatus?.status, refreshAll, t])

  const startDownload = useCallback(
    async (kind: 'kokoro' | 'stanza') => {
      setStarting(kind)
      setActionError(null)
      try {
        const job = await api.startDownload({
          kind,
          precision: kind === 'kokoro' ? precision : undefined,
          mirror: kind === 'stanza' ? mirror : undefined,
        })
        setDownloadStatus(job)
      } catch (error) {
        setActionError(
          error instanceof ApiError
            ? error.message
            : t('models.startFailed', {
                message: error instanceof Error ? error.message : t('common.unknown'),
              })
        )
      } finally {
        setStarting(null)
      }
    },
    [mirror, precision, t]
  )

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

  const voiceGroups = useMemo(() => {
    const all = voices?.voices ?? models?.kokoro.voices ?? []
    const groups = [
      { label: t('models.voiceGroupAmericanFemale'), prefix: 'af_' },
      { label: t('models.voiceGroupAmericanMale'), prefix: 'am_' },
      { label: t('models.voiceGroupBritishFemale'), prefix: 'bf_' },
      { label: t('models.voiceGroupBritishMale'), prefix: 'bm_' },
    ]
    const prefixes = new Set(groups.map((group) => group.prefix))
    return [
      ...groups.map((group) => ({
        label: group.label,
        voices: all.filter((voice) => voice.startsWith(group.prefix)),
      })),
      {
        label: t('models.voiceGroupOther'),
        voices: all.filter(
          (voice) => !Array.from(prefixes).some((prefix) => voice.startsWith(prefix))
        ),
      },
    ].filter((group) => group.voices.length > 0)
  }, [models?.kokoro.voices, t, voices?.voices])

  const defaultVoice = voices?.default_voice ?? models?.kokoro.default_voice ?? 'af_heart'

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
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} />
        <Dialog.Content className={s.Dialog}>
          <Dialog.Description className="sr-only">{t('settings.modelsDesc')}</Dialog.Description>
          <header className={s.Header}>
            <Dialog.Title className={s.Title}>{t('settings.title')}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" icon size="sm" aria-label={t('settings.close')}>
                <X size={16} />
              </Button>
            </Dialog.Close>
          </header>

          <div className={s.Body}>
            <nav className={s.Sider} aria-label={t('settings.title')}>
              <button
                className={cx(s.Tab, tab === 'appearance' && s.TabActive)}
                onClick={() => onTabChange('appearance')}
              >
                <Palette size={16} />
                {t('settings.tabAppearance')}
              </button>
              <button
                className={cx(s.Tab, tab === 'models' && s.TabActive)}
                onClick={() => onTabChange('models')}
              >
                <Waypoints size={16} />
                {t('settings.tabModels')}
              </button>
              <button
                className={cx(s.Tab, tab === 'keyboard' && s.TabActive)}
                onClick={() => onTabChange('keyboard')}
              >
                <KeyboardIcon size={16} />
                {t('settings.tabKeyboard')}
              </button>
            </nav>

            <div className={s.Content}>
              {tab === 'appearance' && (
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
              )}

              {tab === 'models' && (
                <section className={s.Section}>
                  <div className={s.SectionHead}>
                    <h3>{t('settings.tabModels')}</h3>
                    <p>{t('settings.modelsDesc')}</p>
                  </div>

                  {modelsError && (
                    <div className={s.ErrorBanner}>
                      <AlertCircle size={15} />
                      <span>{modelsError}</span>
                      <Button variant="ghost" size="sm" onClick={refreshAll}>
                        {t('common.retry')}
                      </Button>
                    </div>
                  )}
                  {actionError && (
                    <div className={s.ErrorBanner}>
                      <AlertCircle size={15} />
                      <span>{actionError}</span>
                      <Button variant="ghost" size="sm" onClick={() => setActionError(null)}>
                        {t('settings.close')}
                      </Button>
                    </div>
                  )}

                  {downloadStatus && downloadStatus.status !== 'idle' && (
                    <div
                      className={cx(
                        s.DownloadPanel,
                        downloadStatus.status === 'error' && s.DownloadFailed,
                        downloadStatus.status === 'done' && s.DownloadDone
                      )}
                    >
                      <div className={s.DownloadHead}>
                        <span className={s.DownloadTitle}>
                          {downloadStatus.status === 'error' ? (
                            <AlertCircle size={15} />
                          ) : downloadStatus.status === 'done' ? (
                            <CheckCircle2 size={15} />
                          ) : (
                            <LoaderCircle size={15} className={s.Spin} />
                          )}
                          {downloadStatus.kind === 'kokoro'
                            ? t('models.kokoroTitle')
                            : t('models.stanzaTitle')}
                        </span>
                        <span className={s.DownloadStage}>
                          {downloadStatus.status === 'error'
                            ? t('models.downloadFailed', {
                                message: downloadStatus.error ?? '',
                              })
                            : downloadStatus.status === 'done'
                              ? t('models.downloadDone')
                              : downloadStatus.stage || t('models.running')}
                        </span>
                      </div>

                      {downloadStatus.status === 'running' && (
                        <>
                          <div className={s.ProgressBar}>
                            <span
                              style={{
                                width: `${downloadPercent ?? 35}%`,
                              }}
                              data-indeterminate={downloadPercent === null}
                            />
                          </div>
                          <div className={s.DownloadMeta}>
                            <span>
                              {downloadPercent !== null && downloadPercent !== undefined
                                ? formatPercent(downloadPercent / 100)
                                : t('models.running')}
                            </span>
                            <span>
                              {downloadStatus.total
                                ? t('models.downloadProgress', {
                                    downloaded: formatBytes(downloadStatus.downloaded),
                                    total: formatBytes(downloadStatus.total),
                                  })
                                : t('models.downloadUnknown', {
                                    downloaded: formatBytes(downloadStatus.downloaded),
                                  })}
                            </span>
                          </div>
                        </>
                      )}

                      {(downloadStatus.status === 'done' || downloadStatus.status === 'error') && (
                        <Button variant="ghost" size="sm" onClick={() => setDownloadStatus(null)}>
                          {t('models.close')}
                        </Button>
                      )}
                    </div>
                  )}

                  <article className={s.ModelCard}>
                    <div className={s.ModelHead}>
                      <span className={s.ModelIcon}>
                        <Waypoints size={18} />
                      </span>
                      <div className={s.ModelTitle}>
                        <h4>{t('models.stanzaTitle')}</h4>
                        <p>{t('settings.stanzaHint')}</p>
                      </div>
                      <span className={cx(s.Status, stanzaReady ? s.StatusReady : s.StatusMissing)}>
                        {stanzaReady ? <CheckCircle2 size={12} /> : <DownloadCloud size={12} />}
                        {stanzaReady ? t('settings.ready') : t('settings.missing')}
                      </span>
                    </div>

                    <label className={s.CheckRow}>
                      <input
                        type="checkbox"
                        checked={mirror}
                        onChange={(event) => setMirror(event.target.checked)}
                      />
                      <span>
                        <strong>{t('models.mirror')}</strong>
                        <small>{t('models.mirrorHint')}</small>
                      </span>
                    </label>

                    <Button
                      variant="primary"
                      disabled={running || starting !== null}
                      onClick={() => startDownload('stanza')}
                    >
                      {runningKind === 'stanza' || starting === 'stanza' ? (
                        <LoaderCircle size={15} className={s.Spin} />
                      ) : stanzaReady ? (
                        <RotateCw size={15} />
                      ) : (
                        <DownloadCloud size={15} />
                      )}
                      {runningKind === 'stanza'
                        ? t('models.downloading')
                        : stanzaReady
                          ? t('models.redownload')
                          : t('models.stanzaDownload')}
                    </Button>
                  </article>

                  <article className={s.ModelCard}>
                    <div className={s.ModelHead}>
                      <span className={cx(s.ModelIcon, s.ModelIconAudio)}>
                        <Volume2 size={18} />
                      </span>
                      <div className={s.ModelTitle}>
                        <h4>{t('models.kokoroTitle')}</h4>
                        <p>{t('settings.kokoroHint')}</p>
                      </div>
                      <span className={cx(s.Status, kokoroReady ? s.StatusReady : s.StatusMissing)}>
                        {kokoroReady ? <CheckCircle2 size={12} /> : <DownloadCloud size={12} />}
                        {kokoroReady ? t('settings.ready') : t('settings.missing')}
                      </span>
                    </div>

                    <div className={s.MetaRow}>
                      <span>{t('settings.modelSize')}</span>
                      <strong>
                        {formatBytes(models?.kokoro.model_size)} ·{' '}
                        {formatBytes(models?.kokoro.voices_size)}
                      </strong>
                    </div>
                    <div className={s.MetaRow}>
                      <span>{t('models.voices')}</span>
                      <strong>
                        {models?.kokoro.voices.length
                          ? t('models.voicesCount', {
                              count: models.kokoro.voices.length,
                            })
                          : t('models.noVoices')}
                      </strong>
                    </div>

                    <Field
                      label={t('models.precision')}
                      hint={t('models.currentPrecision', {
                        precision: models?.kokoro.precision ?? '—',
                      })}
                      htmlFor="precision-select"
                    >
                      <Select
                        id="precision-select"
                        value={precision}
                        disabled={running}
                        onChange={(event) => setPrecision(event.target.value as Precision)}
                      >
                        <option value="int8">{t('models.precisionInt8')}</option>
                        <option value="full">{t('models.precisionFull')}</option>
                        <option value="fp16">{t('models.precisionFp16')}</option>
                      </Select>
                    </Field>

                    <Button
                      variant="primary"
                      disabled={running || starting !== null}
                      onClick={() => startDownload('kokoro')}
                    >
                      {runningKind === 'kokoro' || starting === 'kokoro' ? (
                        <LoaderCircle size={15} className={s.Spin} />
                      ) : kokoroReady ? (
                        <RotateCw size={15} />
                      ) : (
                        <DownloadCloud size={15} />
                      )}
                      {runningKind === 'kokoro'
                        ? t('models.downloading')
                        : kokoroReady
                          ? t('models.redownload')
                          : t('models.kokoroDownload')}
                    </Button>
                  </article>

                  <div className={s.SubSection}>
                    <div className={s.SubHead}>
                      <h4>{t('settings.kokoroSettings')}</h4>
                      <p>{t('models.voiceDesc')}</p>
                    </div>

                    <Field label={t('models.voiceTitle')} htmlFor="voice-select">
                      <Select
                        id="voice-select"
                        value={settings.voice}
                        onChange={(event) => updateSettings({ voice: event.target.value })}
                      >
                        {voiceGroups.length === 0 && (
                          <option value={settings.voice}>{voiceLabel(settings.voice)}</option>
                        )}
                        {voiceGroups.map((group) => (
                          <optgroup key={group.label} label={group.label}>
                            {group.voices.map((voice) => (
                              <option key={voice} value={voice}>
                                {voiceLabel(voice)}
                                {voice === defaultVoice ? ` · ${t('models.voiceDefault')}` : ''}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </Field>

                    <Field
                      label={t('models.speedTitle')}
                      labelExtra={t('models.speedValue', {
                        value: settings.speed.toFixed(2),
                      })}
                      hint={t('models.speedDesc')}
                    >
                      <div className={s.RangeRow}>
                        <Gauge size={15} />
                        <input
                          className={s.Range}
                          type="range"
                          min={0.5}
                          max={2}
                          step={0.05}
                          value={settings.speed}
                          onChange={(event) =>
                            updateSettings({ speed: Number(event.target.value) })
                          }
                        />
                      </div>
                    </Field>

                    <div className={s.TestRow}>
                      <Button
                        variant="soft"
                        onClick={() => play(t('models.testText'))}
                        disabled={!kokoroReady || testing}
                      >
                        {testing ? (
                          <LoaderCircle size={15} className={s.Spin} />
                        ) : (
                          <Volume2 size={15} />
                        )}
                        {testing ? t('models.testing') : t('models.testVoice')}
                      </Button>
                      {testError && <span className={s.ErrorText}>{testError}</span>}
                    </div>
                  </div>

                  <div className={s.SubSection}>
                    <div className={s.SubHead}>
                      <h4>{t('models.llmTitle')}</h4>
                      <p>{t('models.llmDesc')}</p>
                    </div>

                    <Field
                      label={t('models.llmBaseUrl')}
                      htmlFor="llm-base-url"
                      hint={t('models.llmBaseUrlHint')}
                    >
                      <Input
                        id="llm-base-url"
                        value={settings.llmBaseUrl}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="https://api.openai.com/v1"
                        onChange={(event) => updateSettings({ llmBaseUrl: event.target.value })}
                      />
                    </Field>

                    <Field
                      label={t('models.llmApiKey')}
                      htmlFor="llm-api-key"
                      hint={t('models.llmApiKeyHint')}
                    >
                      <Input
                        id="llm-api-key"
                        type="password"
                        value={settings.llmApiKey}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="sk-..."
                        onChange={(event) => updateSettings({ llmApiKey: event.target.value })}
                      />
                    </Field>

                    <Field
                      label={t('models.llmModel')}
                      htmlFor="llm-model"
                      hint={t('models.llmModelHint')}
                    >
                      <Input
                        id="llm-model"
                        value={settings.llmModel}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="gpt-4o-mini"
                        onChange={(event) => updateSettings({ llmModel: event.target.value })}
                      />
                    </Field>
                  </div>

                  {modelsLoading && (
                    <p className={s.LoadingHint}>
                      <LoaderCircle size={14} className={s.Spin} />
                      {t('common.loading')}
                    </p>
                  )}
                </section>
              )}

              {tab === 'keyboard' && (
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
                        {settings.keyboardTheme === 'custom' ? (
                          <Check size={14} />
                        ) : (
                          <Palette size={14} />
                        )}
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
                              <span className={s.KeyboardColorDescription}>
                                {field.description}
                              </span>
                            </span>
                            <span className={s.KeyboardColorControl}>
                              <span
                                className={s.KeyboardColorChip}
                                style={{ backgroundColor: value }}
                              />
                              <span className={s.KeyboardColorValue}>{value.toUpperCase()}</span>
                              <input
                                type="color"
                                aria-label={field.label}
                                className={s.KeyboardColorInput}
                                value={value}
                                onChange={(event) =>
                                  changeKeyboardColor(field.key, event.target.value)
                                }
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
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
