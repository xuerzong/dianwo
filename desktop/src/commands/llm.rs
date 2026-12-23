use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LlmChatRequest {
    url: String,
    api_key: String,
    body: serde_json::Value,
    timeout_secs: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LlmHttpResponse {
    status: u16,
    body: String,
}

#[tauri::command]
pub async fn llm_chat_completion(request: LlmChatRequest) -> Result<LlmHttpResponse, String> {
    let url = reqwest::Url::parse(&request.url)
        .map_err(|error| format!("大模型接口地址无效：{error}"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("大模型接口地址必须以 http:// 或 https:// 开头。".to_string());
    }

    let timeout = Duration::from_secs(request.timeout_secs.unwrap_or(60).clamp(5, 180));
    let client = crate::http::client_builder()
        .timeout(timeout)
        .connect_timeout(Duration::from_secs(10))
        .build()
        .map_err(|error| format!("无法初始化大模型请求：{error}"))?;

    let response = client
        .post(url)
        .header(
            reqwest::header::AUTHORIZATION,
            format!("Bearer {}", request.api_key),
        )
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .header(reqwest::header::ACCEPT, "application/json")
        .json(&request.body)
        .send()
        .await
        .map_err(|error| format!("无法连接大模型接口：{error}"))?;

    let status = response.status().as_u16();
    let body = response
        .text()
        .await
        .map_err(|error| format!("读取大模型响应失败：{error}"))?;
    Ok(LlmHttpResponse { status, body })
}
