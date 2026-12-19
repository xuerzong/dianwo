import type React from 'react'
import { CommandSelect } from '@dianwo/ui'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

interface CollectionMultiSelectProps {
  collections: Collection[]
  value: number[]
  onChange: (value: number[]) => void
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
      value={value.map(String)}
      onValueChange={(next) => onChange(next.map(Number))}
      placeholder={t('library.collectionNone')}
      ariaLabel={ariaLabel}
      options={collections.map((collection) => ({
        value: String(collection.id),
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
