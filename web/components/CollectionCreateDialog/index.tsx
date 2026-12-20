'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { Check, FolderPlus, Palette } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Switch,
  toast,
} from '@dianwo/ui'
import { CreateCollectionFormData, readSchemaMessage } from '@/lib/schemas'
import { CollectionRequestError, createCollection } from '@/services/collections'
import styles from './index.module.less'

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

interface CollectionCreateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: () => void
}

export const CollectionCreateDialog: React.FC<CollectionCreateDialogProps> = ({
  open,
  onOpenChange,
  onCreated,
}) => {
  const router = useRouter()
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [isPublic, setIsPublic] = useState(false)

  const createMutation = useMutation({
    mutationFn: createCollection,
    onSuccess: () => {
      setName('')
      setColor(COLORS[0])
      setIsPublic(false)
      toast.success('集合已创建')
      onOpenChange(false)
      onCreated?.()
      router.refresh()
    },
    onError: (nextError) => {
      const message =
        nextError instanceof CollectionRequestError || nextError instanceof Error
          ? nextError.message
          : '创建失败，请稍后重试。'
      toast.error(message)
    },
  })

  useEffect(() => {
    if (!open) {
      return
    }
    setName('')
    setColor(COLORS[0])
    setIsPublic(false)
    createMutation.reset()
  }, [open])

  const handleOpenChange = (nextOpen: boolean) => {
    if (createMutation.isPending) {
      return
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (createMutation.isPending) {
      return
    }
    const parsed = CreateCollectionFormData.safeParse({ name, color })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    createMutation.mutate({
      name: parsed.data.name,
      color: parsed.data.color,
      visibility: isPublic ? 'public' : 'private',
    })
  }

  const isCustomColor = !COLORS.some((value) => value.toLowerCase() === color.toLowerCase())

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="md" className={styles.Dialog}>
        <DialogHeader className={styles.Header}>
          <div>
            <DialogTitle>
              <FolderPlus className={styles.TitleIcon} />
              创建集合
            </DialogTitle>
            <DialogDescription>填写集合名称和颜色，可设置是否公开分享。</DialogDescription>
          </div>
          <DialogClose aria-label="关闭" disabled={createMutation.isPending} />
        </DialogHeader>

        <form className={styles.Form} onSubmit={handleSubmit}>
          <Input
            autoFocus
            value={name}
            maxLength={50}
            placeholder="集合名称"
            aria-label="集合名称"
            onChange={(event) => setName(event.target.value)}
          />

          <div className={styles.ColorField}>
            <span className={styles.ColorLabel}>
              集合颜色
              <span className={styles.ColorValue}>{color.toUpperCase()}</span>
            </span>
            <div className={styles.ColorRow}>
              {COLORS.map((value) => {
                const active = color.toLowerCase() === value.toLowerCase()
                return (
                  <button
                    key={value}
                    type="button"
                    className={styles.ColorSwatch}
                    data-active={active ? 'true' : undefined}
                    style={{ backgroundColor: value }}
                    aria-label={value}
                    onClick={() => setColor(value)}
                  >
                    {active && <Check className={styles.ColorCheck} />}
                  </button>
                )
              })}
              <label
                className={styles.ColorCustom}
                data-active={isCustomColor ? 'true' : undefined}
                style={isCustomColor ? { backgroundColor: color } : undefined}
                title="自定义颜色"
              >
                {isCustomColor ? (
                  <Check className={styles.ColorCheck} />
                ) : (
                  <Palette className={styles.ColorPalette} />
                )}
                <input
                  type="color"
                  value={color}
                  aria-label="自定义颜色"
                  onChange={(event) => setColor(event.target.value.toLowerCase())}
                />
              </label>
            </div>
          </div>

          <div className={styles.Visibility}>
            <div className={styles.VisibilityText}>
              <span className={styles.VisibilityTitle}>公开我的集合</span>
              <p className={styles.VisibilityHint}>
                公开后会展示在资源页和其他用户可见的你的主页中。
              </p>
            </div>
            <Switch
              checked={isPublic}
              aria-label="公开我的集合"
              onCheckedChange={(checked) => setIsPublic(checked)}
            />
          </div>

          <DialogFooter className={styles.Actions}>
            <Button
              type="button"
              variant="ghost"
              disabled={createMutation.isPending}
              onClick={() => handleOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createMutation.isPending}
              disabled={!name.trim()}
            >
              创建
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
