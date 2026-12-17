use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::error::ApiError;

pub fn json_object(value: Value) -> Result<serde_json::Map<String, Value>, ApiError> {
    match value {
        Value::Object(map) => Ok(map),
        _ => Err(ApiError::validation("请求体必须是一个 JSON 对象。")),
    }
}

pub fn field_string(
    fields: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Option<String>, ApiError> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) => Ok(Some(value.clone())),
        Some(_) => Err(ApiError::validation(format!("字段 {key} 必须是字符串。"))),
    }
}

pub fn field_f64(
    fields: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Option<f64>, ApiError> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Number(number)) => number
            .as_f64()
            .map(Some)
            .ok_or_else(|| ApiError::validation(format!("字段 {key} 必须是数字。"))),
        Some(_) => Err(ApiError::validation(format!("字段 {key} 必须是数字。"))),
    }
}

pub fn field_i64(
    fields: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Option<i64>, ApiError> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Number(number)) => number
            .as_i64()
            .map(Some)
            .ok_or_else(|| ApiError::validation(format!("字段 {key} 必须是整数。"))),
        Some(_) => Err(ApiError::validation(format!("字段 {key} 必须是整数。"))),
    }
}

pub fn field_string_list(
    fields: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Option<Vec<String>>, ApiError> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Array(items)) => {
            let mut values = Vec::with_capacity(items.len());
            for item in items {
                match item {
                    Value::String(value) => values.push(value.clone()),
                    _ => {
                        return Err(ApiError::validation(format!(
                            "字段 {key} 必须是字符串数组。"
                        )));
                    }
                }
            }
            Ok(Some(values))
        }
        Some(_) => Err(ApiError::validation(format!(
            "字段 {key} 必须是字符串数组。"
        ))),
    }
}

pub fn field_optional_string_list(
    fields: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Option<Vec<Option<String>>>, ApiError> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Array(items)) => {
            let mut values = Vec::with_capacity(items.len());
            for item in items {
                match item {
                    Value::String(value) => values.push(Some(value.clone())),
                    Value::Null => values.push(None),
                    _ => {
                        return Err(ApiError::validation(format!(
                            "字段 {key} 必须是字符串数组。"
                        )));
                    }
                }
            }
            Ok(Some(values))
        }
        Some(_) => Err(ApiError::validation(format!(
            "字段 {key} 必须是字符串数组。"
        ))),
    }
}

pub fn field_typed_list<T: DeserializeOwned>(
    fields: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Option<Vec<T>>, ApiError> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Array(_)) => {
            let value = fields.get(key).cloned().unwrap_or(Value::Null);
            serde_json::from_value::<Vec<T>>(value)
                .map(Some)
                .map_err(|error| ApiError::validation(format!("字段 {key} 格式无效：{error}")))
        }
        Some(_) => Err(ApiError::validation(format!("字段 {key} 必须是数组。"))),
    }
}
