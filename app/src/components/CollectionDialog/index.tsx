import type React from 'react'
import { useEffect, useId, useState } from 'react'
import { Check, Palette } from 'lucide-react'
import { api, ApiError } from '@/api/client'
import { BackButton } from '@/components/BackButton'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@dianwo.co/ui'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import { cx } from '@/utils'
import s from './index.module.less'

const COLORS = [
  '#3d8bff',
  '#22c55e',
  '#f97316',
  '#ef4444',
  '#a855f7',
  '#14b8a6',
  '#eab308',
  '#ec4899',
]

interface CollectionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  collection?: Collection | null
  onSaved: (collection: Collection) => void
}

export const CollectionDialog: React.FC<CollectionDialogProps> = ({
  open,
  onOpenChange,
  collection,
  onSaved,
}) => {
  const t = useTranslate()
  const editing = Boolean(collection)
  const formId = useId()
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    setName(collection?.name ?? '')
    setColor(collection?.color?.toLowerCase() ?? COLORS[0])
    setError(null)
  }, [collection, open])

  const handleOpenChange = (next: boolean) => {
    if (busy) {
      return
    }
    if (!next) {
      setName('')
      setColor(COLORS[0])
      setError(null)
    }
    onOpenChange(next)
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      const saved = collection
        ? await api.updateCollection(collection.id, { name: trimmed, color })
        : await api.createCollection(trimmed, color)
      onSaved(saved)
      setName('')
      setColor(COLORS[0])
      onOpenChange(false)
    } catch (nextError) {
      setError(
        nextError instanceof ApiError
          ? nextError.message
          : t(editing ? 'library.collectionUpdateFailed' : 'library.collectionCreateFailed', {
              message: nextError instanceof Error ? nextError.message : t('common.unknown'),
            })
      )
    } finally {
      setBusy(false)
    }
  }

  const isCustom = !COLORS.some((value) => value.toLowerCase() === color.toLowerCase())

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} mobilePresentation="page">
      <DialogContent size="md" className={s.Dialog}>
        <DialogHeader className={s.Header}>
          <BackButton
            className={s.MobileBack}
            onClick={() => handleOpenChange(false)}
            disabled={busy}
          />
          <DialogTitle className={s.Title}>
            {editing ? t('library.collectionEdit') : t('library.collectionNew')}
          </DialogTitle>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            className={s.MobileSubmit}
            loading={busy}
            disabled={busy || !name.trim()}
          >
            {editing ? t('common.save') : t('common.create')}
          </Button>
          <DialogClose className={s.CloseButton} aria-label={t('common.close')} disabled={busy} />
        </DialogHeader>

        <form id={formId} className={s.Body} onSubmit={handleSubmit}>
          <Input
            autoFocus
            value={name}
            maxLength={50}
            placeholder={t('library.collectionNamePlaceholder')}
            aria-label={t('library.collectionName')}
            onChange={(event) => setName(event.target.value)}
          />

          <div className={s.ColorField}>
            <span className={s.ColorLabel}>
              {t('library.collectionColor')}
              <span className={s.ColorValue}>{color.toUpperCase()}</span>
            </span>
            <div className={s.ColorRow}>
              {COLORS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={cx(s.ColorSwatch, color.toLowerCase() === value && s.ColorActive)}
                  style={{ backgroundColor: value }}
                  aria-label={value}
                  onClick={() => setColor(value)}
                >
                  {color.toLowerCase() === value && <Check />}
                </button>
              ))}
              <label
                className={cx(s.ColorCustom, isCustom && s.ColorActive)}
                style={isCustom ? { backgroundColor: color } : undefined}
                title={t('library.collectionColorCustom')}
              >
                {isCustom ? <Check /> : <Palette />}
                <input
                  type="color"
                  value={color}
                  aria-label={t('library.collectionColorCustom')}
                  onChange={(event) => setColor(event.target.value.toLowerCase())}
                />
              </label>
            </div>
          </div>

          {error && <p className={s.Error}>{error}</p>}
          <DialogFooter className={s.Actions}>
            <Button
              variant="ghost"
              type="button"
              className={s.CancelButton}
              disabled={busy}
              onClick={() => handleOpenChange(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              className={s.SubmitButton}
              loading={busy}
              disabled={busy || !name.trim()}
            >
              {editing ? t('common.save') : t('common.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
