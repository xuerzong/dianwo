import { sql, type SQLWrapper } from 'drizzle-orm'

export const effectiveCollectionContentIdsSql = (collectionIds: SQLWrapper) => {
  const subquery = sql`
    select cc.content_id
    from app_collection_contents cc
    where (
      cc.collection_id in (${collectionIds})
      or (
        cc.collection_id in (
          select ref.forked_from_collection_id
          from app_collections ref
          where ref.id in (${collectionIds})
            and ref.fork_mode = 'reference'
            and ref.forked_from_collection_id is not null
        )
        and not exists (
          select 1
          from app_collections ref
          join app_collection_content_overrides override_row
            on override_row.collection_id = ref.id
          where ref.id in (${collectionIds})
            and ref.fork_mode = 'reference'
            and ref.forked_from_collection_id = cc.collection_id
            and override_row.source_content_id = cc.content_id
        )
      )
    )
    union
    select override_row.content_id
    from app_collection_content_overrides override_row
    join app_collections ref
      on ref.id = override_row.collection_id
    where override_row.collection_id in (${collectionIds})
      and ref.fork_mode = 'reference'
      and override_row.content_id is not null
      and exists (
        select 1
        from app_collection_contents source_link
        where source_link.collection_id = ref.forked_from_collection_id
          and source_link.content_id = override_row.source_content_id
      )
  `
  return sql`(${subquery})`
}
