use crate::error::ApiError;
use crate::state::AppState;
use crate::storage::types::Collection;
use crate::validate::{validate_color, validate_str_len};

use super::types::{CollectionCreate, CollectionUpdate};

pub fn list(state: &AppState) -> Result<Vec<Collection>, ApiError> {
    Ok(state.storage.list_collections()?)
}

pub fn get(state: &AppState, collection_id: i64) -> Result<Collection, ApiError> {
    state
        .storage
        .get_collection(collection_id)?
        .ok_or_else(|| ApiError::not_found("集合不存在。"))
}

pub fn create(state: &AppState, payload: CollectionCreate) -> Result<Collection, ApiError> {
    validate_str_len(&payload.name, 1, 50, "集合名称")?;
    let name = payload.name.trim();
    if name.is_empty() {
        return Err(ApiError::validation("集合名称不能为空。"));
    }
    let color = payload.color.unwrap_or_else(|| "#3d8bff".to_string());
    validate_color(&color)?;
    Ok(state.storage.create_collection(name, &color)?)
}

pub fn update(
    state: &AppState,
    collection_id: i64,
    payload: CollectionUpdate,
) -> Result<Collection, ApiError> {
    validate_str_len(&payload.name, 1, 50, "集合名称")?;
    let name = payload.name.trim();
    if name.is_empty() {
        return Err(ApiError::validation("集合名称不能为空。"));
    }
    if let Some(color) = payload.color.as_deref() {
        validate_color(color)?;
    }
    state
        .storage
        .update_collection(collection_id, name, payload.color.as_deref())?
        .ok_or_else(|| ApiError::not_found("集合不存在。"))
}

pub fn delete(state: &AppState, collection_id: i64) -> Result<(), ApiError> {
    if state.storage.delete_collection(collection_id)? {
        Ok(())
    } else {
        Err(ApiError::not_found("集合不存在。"))
    }
}

#[cfg(test)]
mod tests {
    use crate::services::test_support::*;

    use crate::services::collections;
    use crate::services::types::{CollectionCreate, CollectionUpdate};

    #[test]
    fn collection_crud_and_validation() {
        let (_dir, state) = setup_without_models();
        assert!(collections::list(&state).expect("list").is_empty());

        let created = collections::create(
            &state,
            CollectionCreate {
                name: "  Deck  ".to_string(),
                color: None,
            },
        )
        .expect("create");
        assert_eq!(created.name, "Deck");
        assert_eq!(created.color, "#3d8bff");
        assert_eq!(created.sentence_count, 0);
        let id = created.id;

        let duplicate = expect_err(collections::create(
            &state,
            CollectionCreate {
                name: "deck".to_string(),
                color: None,
            },
        ));
        assert_eq!(duplicate.status, 409);
        assert_eq!(duplicate.detail, "集合「deck」已存在。");

        let blank = expect_err(collections::create(
            &state,
            CollectionCreate {
                name: "   ".to_string(),
                color: None,
            },
        ));
        assert_eq!(blank.status, 422);
        assert_eq!(blank.detail, "集合名称不能为空。");

        let bad_color = expect_err(collections::create(
            &state,
            CollectionCreate {
                name: "Bad".to_string(),
                color: Some("red".to_string()),
            },
        ));
        assert_eq!(bad_color.status, 422);

        let updated = collections::update(
            &state,
            id,
            CollectionUpdate {
                name: "口语".to_string(),
                color: Some("#22c55e".to_string()),
            },
        )
        .expect("update");
        assert_eq!(updated.name, "口语");
        assert_eq!(updated.color, "#22c55e");

        let kept_color = collections::update(
            &state,
            id,
            CollectionUpdate {
                name: "口语 2".to_string(),
                color: None,
            },
        )
        .expect("update");
        assert_eq!(kept_color.color, "#22c55e");
        assert_eq!(collections::get(&state, id).expect("get").name, "口语 2");

        collections::delete(&state, id).expect("delete");
        let missing = expect_err(collections::get(&state, id));
        assert_eq!(missing.status, 404);
        assert_eq!(missing.detail, "集合不存在。");
        let missing_delete = expect_err(collections::delete(&state, id));
        assert_eq!(missing_delete.status, 404);
    }
}
