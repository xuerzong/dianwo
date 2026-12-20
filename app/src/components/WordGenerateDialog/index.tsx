import React, { useEffect, useState } from 'react'
import {
  Button,
  Checkbox,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  NumberInput,
} from '@dianwo.co/ui'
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
    if (open) {
      setDraft(options)
    }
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
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.phonetic}
                    onCheckedChange={(checked) => update({ phonetic: checked })}
                  >
                    {t('words.optPhonetic')}
                  </Checkbox>
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.meaning}
                    onCheckedChange={(checked) => update({ meaning: checked })}
                  >
                    {t('words.optMeaning')}
                  </Checkbox>
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.inflections}
                    onCheckedChange={(checked) => update({ inflections: checked })}
                  >
                    {t('words.optInflections')}
                  </Checkbox>
                </div>
              </section>

              <section className={s.Module}>
                <h4 className={s.ModuleTitle}>{t('words.kindPhrase')}</h4>
                <div className={s.Toggles}>
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.collocations}
                    onCheckedChange={(checked) => update({ collocations: checked })}
                  >
                    {t('words.optCollocations')}
                  </Checkbox>
                  {draft.collocations && (
                    <Checkbox
                      className={s.Toggle}
                      checked={draft.collocation_examples}
                      onCheckedChange={(checked) => update({ collocation_examples: checked })}
                    >
                      {t('words.optCollocationExamples')}
                    </Checkbox>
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
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.overwrite_examples}
                    onCheckedChange={(checked) => update({ overwrite_examples: checked })}
                  >
                    {t('words.overwriteExamples')}
                  </Checkbox>
                )}
              </section>
            </>
          ) : (
            <>
              <section className={s.Module}>
                <h4 className={s.ModuleTitle}>{t('words.optMeaning')}</h4>
                <div className={s.Toggles}>
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.meaning}
                    onCheckedChange={(checked) => update({ meaning: checked })}
                  >
                    {t('words.optMeaning')}
                  </Checkbox>
                </div>
              </section>

              <section className={s.Module}>
                <h4 className={s.ModuleTitle}>{t('words.optExamples')}</h4>
                <div className={s.Toggles}>
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.examples}
                    onCheckedChange={(checked) => update({ examples: checked })}
                  >
                    {t('words.optExamples')}
                  </Checkbox>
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
                  <Checkbox
                    className={s.Toggle}
                    checked={draft.overwrite_examples}
                    onCheckedChange={(checked) => update({ overwrite_examples: checked })}
                  >
                    {t('words.overwriteExamples')}
                  </Checkbox>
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
