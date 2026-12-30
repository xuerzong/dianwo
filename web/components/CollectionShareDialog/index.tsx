'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { Check, Copy, Share2 } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from '@dianwo.co/ui'
import { copyText } from '@/lib/clipboard'
import type { AppCollectionResponseData } from '@/lib/schemas/app'
import { CollectionRequestError, shareCollection } from '@/services/collections'
import styles from './index.module.less'

interface CollectionShareDialogProps {
  collection: AppCollectionResponseData
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const CollectionShareDialog: React.FC<CollectionShareDialogProps> = ({
  collection,
  open,
  onOpenChange,
}) => {
  const router = useRouter()
  const [shareId, setShareId] = useState(collection.share_id)
  const [sharingEnabled, setSharingEnabled] = useState(
    Boolean(collection.share_id) && collection.visibility === 'public'
  )
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setShareId(collection.share_id)
    setSharingEnabled(Boolean(collection.share_id) && collection.visibility === 'public')
  }, [collection])

  useEffect(() => {
    if (!sharingEnabled || !shareId) {
      setShareUrl('')
      return
    }
    setShareUrl(`${window.location.origin}/share/${encodeURIComponent(shareId)}`)
  }, [shareId, sharingEnabled])

  useEffect(() => {
    if (!open) {
      setCopied(false)
    }
  }, [open])

  const shareMutation = useMutation({
    mutationFn: () => shareCollection(collection.id),
    onSuccess: (nextCollection) => {
      setShareId(nextCollection.share_id)
      setSharingEnabled(Boolean(nextCollection.share_id) && nextCollection.visibility === 'public')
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

  const handleCopy = async () => {
    if (!shareUrl) {
      return
    }
    const success = await copyText(shareUrl)
    if (!success) {
      toast.error('复制失败，请手动复制分享链接。')
      return
    }
    setCopied(true)
    toast.success('分享链接已复制')
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (shareMutation.isPending) {
      return
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div>
            <DialogTitle>分享集合</DialogTitle>
            <DialogDescription>
              {sharingEnabled
                ? '通过此链接邀请其他用户查看并加入你的集合。'
                : '开启分享后生成链接，其他用户可通过链接查看并加入你的集合。'}
            </DialogDescription>
          </div>
          <DialogClose aria-label="关闭" disabled={shareMutation.isPending} />
        </DialogHeader>

        {sharingEnabled && shareUrl ? (
          <>
            <div className={styles.Body}>
              <span className={styles.Label}>分享链接</span>
              <pre className={styles.Link} aria-label="分享链接">
                <code>{shareUrl}</code>
              </pre>
            </div>
            <DialogFooter>
              <Button type="button" variant="primary" onClick={() => handleCopy()}>
                {copied ? <Check className={styles.Icon} /> : <Copy className={styles.Icon} />}
                {copied ? '已复制' : '复制链接'}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <DialogFooter>
            <Button
              type="button"
              variant="primary"
              loading={shareMutation.isPending}
              onClick={() => shareMutation.mutate()}
            >
              {!shareMutation.isPending && <Share2 className={styles.Icon} />}
              开启分享
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
