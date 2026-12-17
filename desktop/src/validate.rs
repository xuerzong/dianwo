use crate::error::ApiError;

pub fn validate_str_len(value: &str, min: usize, max: usize, label: &str) -> Result<(), ApiError> {
    let length = value.chars().count();
    if length < min || length > max {
        return Err(ApiError::validation(format!(
            "{label}长度需在 {min} 到 {max} 个字符之间。"
        )));
    }
    Ok(())
}

pub fn validate_color(color: &str) -> Result<(), ApiError> {
    let bytes = color.as_bytes();
    if bytes.len() == 7
        && bytes[0] == b'#'
        && bytes[1..].iter().all(|byte| byte.is_ascii_hexdigit())
    {
        Ok(())
    } else {
        Err(ApiError::validation("颜色格式无效，应为 #RRGGBB。"))
    }
}

pub fn validate_speed(speed: f64) -> Result<(), ApiError> {
    if !speed.is_finite() || !(0.5..=2.0).contains(&speed) {
        return Err(ApiError::validation("速度需在 0.5 到 2.0 之间。"));
    }
    Ok(())
}

pub fn validate_rating(rating: i64) -> Result<(), ApiError> {
    if !(1..=4).contains(&rating) {
        return Err(ApiError::validation("评分只能是 1、2、3 或 4。"));
    }
    Ok(())
}
