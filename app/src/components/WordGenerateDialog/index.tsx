import React, { useEffect, useState } from 'react'
import { Dialog } from 'radix-ui'
import { X } from 'lucide-react'
import { Button } from '@/components/base/Button'
import { NumberInput } from '@/components/base/NumberInput'
import { useDialogZIndex } from '@/hooks/useDialogZIndex'
import { useTranslate } from '@/services/i18n'
import type { WordGenerateOptions, WordKind } from '@/types'
import s from './index.module.less'

interface WordGenerateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: WordKind
  options: WordGenerateOptions
  onConfirm: (options: WordGenerateOptions) => void
}

export const WordGenerateDialog: React.FC<WordGenerateDialogProps> = ({
  open,
  onOpenChange,
  kind,
  options,
  onConfirm,
}) => {
  const t = useTranslate()
  const zIndex = useDialogZIndex(open)
  const [draft, setDraft] = useState(options)

  useEffect(() => {
    if (open) setDraft(options)
  }, [open, options])

  const update = (patch: Partial<WordGenerateOptions>) => {
    setDraft((current) => ({ ...current, ...patch }))
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} style={{ zIndex }} />
        <Dialog.Content className={s.Dialog} style={{ zIndex: zIndex + 1 }}>
          <div className={s.Head}>
            <div>
              <Dialog.Title className={s.Title}>{t('words.generateOptions')}</Dialog.Title>
              <Dialog.Description className={s.Description}>
                {t('words.generateOptionsDesc')}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className={s.Close} aria-label={t('common.close')}>
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>

          <div className={s.Modules}>
            {kind === 'word' ? (
              <>
                <section className={s.Module}>
                  <h4 className={s.ModuleTitle}>{t('words.kindWord')}</h4>
                  <div className={s.Toggles}>
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.phonetic}
                        onChange={(event) => update({ phonetic: event.target.checked })}
                      />
                      {t('words.optPhonetic')}
                    </label>
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.meaning}
                        onChange={(event) => update({ meaning: event.target.checked })}
                      />
                      {t('words.optMeaning')}
                    </label>
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.inflections}
                        onChange={(event) => update({ inflections: event.target.checked })}
                      />
                      {t('words.optInflections')}
                    </label>
                  </div>
                </section>

                <section className={s.Module}>
                  <h4 className={s.ModuleTitle}>{t('words.kindPhrase')}</h4>
                  <div className={s.Toggles}>
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.collocations}
                        onChange={(event) => update({ collocations: event.target.checked })}
                      />
                      {t('words.optCollocations')}
                    </label>
                    {draft.collocations && (
                      <label className={s.Toggle}>
                        <input
                          type="checkbox"
                          checked={draft.collocation_examples}
                          onChange={(event) =>
                            update({ collocation_examples: event.target.checked })
                          }
                        />
                        {t('words.optCollocationExamples')}
                      </label>
                    )}
                  </div>
                  {draft.collocations && (
                    <div className={s.OptionNumber}>
                      <span>{t('words.collocationLimit')}</span>
                      <NumberInput
                        value={draft.collocation_limit}
                        min={1}
                        max={10}
                        ariaLabel={t('words.collocationLimit')}
                        onChange={(value) => update({ collocation_limit: value })}
                      />
                    </div>
                  )}
                  {draft.collocations && draft.collocation_examples && (
                    <div className={s.OptionNumber}>
                      <span>{t('words.examplesPerCollocation')}</span>
                      <NumberInput
                        value={draft.examples_per_collocation}
                        min={1}
                        max={3}
                        ariaLabel={t('words.examplesPerCollocation')}
                        onChange={(value) => update({ examples_per_collocation: value })}
                      />
                    </div>
                  )}
                  {draft.collocations && draft.collocation_examples && (
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.overwrite_examples}
                        onChange={(event) => update({ overwrite_examples: event.target.checked })}
                      />
                      {t('words.overwriteExamples')}
                    </label>
                  )}
                </section>
              </>
            ) : (
              <>
                <section className={s.Module}>
                  <h4 className={s.ModuleTitle}>{t('words.optMeaning')}</h4>
                  <div className={s.Toggles}>
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.meaning}
                        onChange={(event) => update({ meaning: event.target.checked })}
                      />
                      {t('words.optMeaning')}
                    </label>
                  </div>
                </section>

                <section className={s.Module}>
                  <h4 className={s.ModuleTitle}>{t('words.optExamples')}</h4>
                  <div className={s.Toggles}>
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.examples}
                        onChange={(event) => update({ examples: event.target.checked })}
                      />
                      {t('words.optExamples')}
                    </label>
                  </div>
                  {draft.examples && (
                    <div className={s.OptionNumber}>
                      <span>{t('words.exampleLimit')}</span>
                      <NumberInput
                        value={draft.example_limit}
                        min={1}
                        max={6}
                        ariaLabel={t('words.exampleLimit')}
                        onChange={(value) => update({ example_limit: value })}
                      />
                    </div>
                  )}
                  {draft.examples && (
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={draft.overwrite_examples}
                        onChange={(event) => update({ overwrite_examples: event.target.checked })}
                      />
                      {t('words.overwriteExamples')}
                    </label>
                  )}
                </section>
              </>
            )}
          </div>

          <div className={s.Footer}>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                onConfirm(draft)
                onOpenChange(false)
              }}
            >
              {t('words.generateAction')}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
