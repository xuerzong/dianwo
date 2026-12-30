'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { Button, FolderIcon, toast } from '@dianwo.co/ui'
import type { AppCollectionResponseData } from '@/lib/schemas/app'
import { CollectionRequestError, joinCollection } from '@/services/collections'
import { LoginDialog } from '@/components/LoginDialog'
import styles from './index.module.less'

interface ShareCollectionViewProps {
  collection: AppCollectionResponseData
  ownerName: string
  joined?: boolean
}

export const ShareCollectionView: React.FC<ShareCollectionViewProps> = ({
  collection,
  ownerName,
  joined = false,
}) => {
  const router = useRouter()
  const [isJoined, setIsJoined] = useState(joined)
  const [loginOpen, setLoginOpen] = useState(false)

  useEffect(() => {
    setIsJoined(joined)
  }, [joined])

  const addMutation = useMutation({
    mutationFn: () => joinCollection(collection.id),
    onSuccess: () => {
      setIsJoined(true)
      toast.success('已添加到我的')
      router.refresh()
    },
    onError: (nextError) => {
      if (nextError instanceof CollectionRequestError && nextError.status === 401) {
        setLoginOpen(true)
        return
      }
      toast.error(nextError instanceof Error ? nextError.message : '添加失败，请稍后重试。')
    },
  })

  const handleAdd = () => {
    if (addMutation.isPending) {
      return
    }
    addMutation.mutate()
  }

  return (
    <>
      <section className={styles.Card} aria-label={collection.name}>
        <FolderIcon
          color={collection.color}
          label={collection.name}
          showLabel={false}
          className={styles.Folder}
        />
        <div className={styles.Text}>
          <p className={styles.From}>来自 {ownerName} 的分享</p>
          <h1 className={styles.Name}>{collection.name}</h1>
        </div>
        <Button
          type="button"
          variant="primary"
          className={styles.Action}
          disabled={isJoined}
          loading={addMutation.isPending}
          onClick={() => handleAdd()}
        >
          {isJoined ? '已添加' : '添加到我的'}
        </Button>
      </section>
      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </>
  )
}
