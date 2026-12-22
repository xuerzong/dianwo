import type React from 'react'
import { CommandSelect } from '@dianwo.co/ui'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

interface CollectionMultiSelectProps {
  collections: Collection[]
  value: string[]
  onChange: (value: string[]) => void
  id?: string
  ariaLabel?: string
}

export const CollectionMultiSelect: React.FC<CollectionMultiSelectProps> = ({
  collections,
  value,
  onChange,
  id,
  ariaLabel,
}) => {
  const t = useTranslate()

  return (
    <CommandSelect
      multiple
      id={id}
      value={value}
      onValueChange={onChange}
      placeholder={t('library.collectionNone')}
      ariaLabel={ariaLabel}
      options={collections.map((collection) => ({
        value: collection.id,
        keywords: [collection.name],
        label: (
          <span className={s.Option}>
            <span className={s.Dot} style={{ backgroundColor: collection.color }} />
            <span className={s.Name}>{collection.name}</span>
          </span>
        ),
      }))}
    />
  )
}
