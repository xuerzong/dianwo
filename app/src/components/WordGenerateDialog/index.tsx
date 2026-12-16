import React, { useEffect, useState } from 'react'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  NumberInput,
} from '@dianwo/ui'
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
  const [draft, setDraft] = useState(options)

  useEffect(() => {
    if (open) setDraft(options)
  }, [open, options])

  const update = (patch: Partial<WordGenerateOptions>) => {
    setDraft((current) => ({ ...current, ...patch }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <div>
            <DialogTitle>{t('words.generateOptions')}</DialogTitle>
            <DialogDescription>{t('words.generateOptionsDesc')}</DialogDescription>
          </div>
          <DialogClose aria-label={t('common.close')} />
        </DialogHeader>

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
                        onChange={(event) => update({ collocation_examples: event.target.checked })}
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

        <DialogFooter>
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
