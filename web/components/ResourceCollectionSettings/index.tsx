'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { Check, Palette, Trash2 } from 'lucide-react'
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
  toast,
} from '@dianwo.co/ui'
import { UpdateCollectionFormData, readSchemaMessage } from '@/lib/schemas'
import type { AppCollectionResponseData } from '@/lib/schemas/app'
import {
  CollectionRequestError,
  deleteCollection,
  shareCollection,
  updateCollection,
} from '@/services/collections'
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

interface ResourceCollectionSettingsProps {
  collection: AppCollectionResponseData
}

export const ResourceCollectionSettings: React.FC<ResourceCollectionSettingsProps> = ({
  collection,
}) => {
  const router = useRouter()
  const [name, setName] = useState(collection.name)
  const [color, setColor] = useState(collection.color)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [shareId, setShareId] = useState(collection.share_id)
  const [shareUrl, setShareUrl] = useState('')

  useEffect(() => {
    setName(collection.name)
    setColor(collection.color)
    setShareId(collection.share_id)
  }, [collection])

  useEffect(() => {
    if (!shareId) {
      setShareUrl('')
      return
    }
    setShareUrl(`${window.location.origin}/share/${encodeURIComponent(shareId)}`)
  }, [shareId])

  const updateMutation = useMutation({
    mutationFn: (input: { name: string; color: string }) => {
      return updateCollection(collection.id, input)
    },
    onSuccess: () => {
      toast.success('设置已保存')
      router.refresh()
    },
    onError: (nextError) => {
      toast.error(
        nextError instanceof CollectionRequestError || nextError instanceof Error
          ? nextError.message
          : '保存失败，请稍后重试。'
      )
    },
  })

  const shareMutation = useMutation({
    mutationFn: () => shareCollection(collection.id),
    onSuccess: (nextCollection) => {
      setShareId(nextCollection.share_id)
      toast.success('分享链接已生成')
      router.refresh()
    },
    onError: (nextError) => {
      toast.error(
        nextError instanceof CollectionRequestError || nextError instanceof Error
          ? nextError.message
          : '分享失败，请稍后重试。'
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteCollection(collection.id),
    onSuccess: () => {
      setDeleteOpen(false)
      toast.success('集合已删除')
      router.push('/resources')
      router.refresh()
    },
    onError: (nextError) => {
      toast.error(
        nextError instanceof CollectionRequestError || nextError instanceof Error
          ? nextError.message
          : '删除失败，请稍后重试。'
      )
    },
  })

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (updateMutation.isPending) {
      return
    }
    const parsed = UpdateCollectionFormData.safeParse({ name, color })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    updateMutation.mutate({ name: parsed.data.name, color: parsed.data.color })
  }

  const isCustomColor = !COLORS.some((value) => value.toLowerCase() === color.toLowerCase())

  const handleDeleteOpenChange = (nextOpen: boolean) => {
    if (deleteMutation.isPending) {
      return
    }
    setDeleteOpen(nextOpen)
    if (!nextOpen) {
      setDeleteConfirmText('')
    }
  }

  const handleDelete = () => {
    if (deleteMutation.isPending || deleteConfirmText.trim() !== '删除') {
      return
    }
    deleteMutation.mutate()
  }

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success('分享链接已复制')
    } catch {
      toast.error('复制失败，请手动复制分享链接。')
    }
  }

  return (
    <div className={styles.Content}>
      <header className={styles.Header}>
        <h1 className={styles.Title}>集合设置</h1>
        <p className={styles.Description}>{collection.name}</p>
      </header>

      <form className={styles.Card} onSubmit={handleSubmit}>
        <section className={styles.Section}>
          <div className={styles.Field}>
            <label className={styles.Label} htmlFor="collection-settings-name">
              集合名称
            </label>
            <Input
              id="collection-settings-name"
              value={name}
              maxLength={50}
              placeholder="集合名称"
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className={styles.Field}>
            <span className={styles.Label}>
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
        </section>

        <div className={styles.Actions}>
          <Button
            type="submit"
            variant="primary"
            loading={updateMutation.isPending}
            disabled={deleteMutation.isPending}
          >
            保存设置
          </Button>
        </div>
      </form>

      <section className={styles.ModuleCard}>
        <div className={styles.ModuleText}>
          <h2 className={styles.ModuleTitle}>分享链接</h2>
          <p className={styles.ModuleDescription}>
            {shareId
              ? '通过此链接邀请其他用户查看并加入你的集合。'
              : '点击分享后生成链接，其他用户可通过该链接查看并加入。'}
          </p>
        </div>
        <div className={styles.ShareActions}>
          {shareId ? (
            <>
              <pre className={styles.ShareCode} aria-label="分享链接">
                <code>{shareUrl}</code>
              </pre>
              <Button
                type="button"
                variant="secondary"
                className={styles.ModuleButton}
                disabled={updateMutation.isPending || deleteMutation.isPending}
                onClick={() => {
                  handleCopyShareLink()
                }}
              >
                复制链接
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              className={styles.ModuleButton}
              loading={shareMutation.isPending}
              disabled={updateMutation.isPending || deleteMutation.isPending}
              onClick={() => {
                shareMutation.mutate()
              }}
            >
              分享
            </Button>
          )}
        </div>
      </section>

      <section className={styles.ModuleCard}>
        <div className={styles.ModuleText}>
          <h2 className={styles.ModuleTitle}>删除集合</h2>
          <p className={styles.ModuleDescription}>删除后无法恢复，集合中的内容可能被一并移除。</p>
        </div>
        <Button
          type="button"
          variant="danger"
          className={styles.ModuleButton}
          disabled={updateMutation.isPending}
          onClick={() => {
            setDeleteConfirmText('')
            setDeleteOpen(true)
          }}
        >
          <Trash2 className={styles.ModuleButtonIcon} />
          删除集合
        </Button>
      </section>

      <Dialog open={deleteOpen} onOpenChange={handleDeleteOpenChange}>
        <DialogContent size="sm">
          <DialogHeader>
            <div>
              <DialogTitle>删除集合</DialogTitle>
              <DialogDescription>
                删除「{collection.name}
                」后无法恢复，集合中的内容可能被一并移除。请输入「删除」以确认。
              </DialogDescription>
            </div>
            <DialogClose aria-label="关闭" disabled={deleteMutation.isPending} />
          </DialogHeader>
          <div className={styles.DialogBody}>
            <Input
              autoFocus
              value={deleteConfirmText}
              placeholder="请输入「删除」"
              aria-label="输入删除确认文字"
              onChange={(event) => setDeleteConfirmText(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={deleteMutation.isPending}
              onClick={() => handleDeleteOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deleteMutation.isPending}
              disabled={deleteConfirmText.trim() !== '删除'}
              onClick={() => handleDelete()}
            >
              确定
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
