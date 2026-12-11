import type React from 'react'
import { useState } from 'react'
import { Dialog } from 'radix-ui'
import { FolderPlus, LoaderCircle, X } from 'lucide-react'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { Input } from '@/components/base/Input'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

interface CollectionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (collection: Collection) => void
}

export const CollectionDialog: React.FC<CollectionDialogProps> = ({
  open,
  onOpenChange,
  onCreated,
}) => {
  const t = useTranslate()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleOpenChange = (next: boolean) => {
    if (busy) return
    if (!next) {
      setName('')
      setError(null)
    }
    onOpenChange(next)
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    setError(null)
    try {
      const collection = await api.createCollection(trimmed)
      onCreated(collection)
      setName('')
      onOpenChange(false)
    } catch (nextError) {
      setError(
        nextError instanceof ApiError
          ? nextError.message
          : t('library.collectionCreateFailed', {
              message: nextError instanceof Error ? nextError.message : t('common.unknown'),
            })
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} />
        <Dialog.Content className={s.Dialog}>
          <header className={s.Header}>
            <div>
              <Dialog.Title className={s.Title}>
                <FolderPlus size={18} />
                {t('library.collectionNew')}
              </Dialog.Title>
              <Dialog.Description className={s.Description}>
                {t('library.collectionNewDesc')}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" icon size="sm" aria-label={t('common.close')} disabled={busy}>
                <X size={16} />
              </Button>
            </Dialog.Close>
          </header>

          <form className={s.Body} onSubmit={handleSubmit}>
            <Input
              autoFocus
              value={name}
              maxLength={50}
              placeholder={t('library.collectionNamePlaceholder')}
              aria-label={t('library.collectionName')}
              onChange={(event) => setName(event.target.value)}
            />
            {error && <p className={s.Error}>{error}</p>}
            <div className={s.Actions}>
              <Button
                variant="ghost"
                type="button"
                disabled={busy}
                onClick={() => handleOpenChange(false)}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
                {busy && <LoaderCircle size={15} className={s.Spin} />}
                {t('common.create')}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
