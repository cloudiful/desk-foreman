use axum::http::{HeaderMap, header};

use super::BoundsRefusal;

pub const MAX_SERVICE_HEADER_VALUE_BYTES: usize = 2 * 1024;

pub fn header_entry(name: &str, value: &str) -> String {
    format!("{name}: {value}")
}

pub fn parse_header_entry(raw: &str) -> Option<(String, String)> {
    let (name, value) = raw.split_once(':')?;
    let name = name.trim();
    let value = value.trim();
    if name.is_empty() || value.is_empty() {
        return None;
    }
    Some((name.to_ascii_lowercase(), value.to_string()))
}

pub fn permitted_request_headers(
    headers: &HeaderMap,
) -> Result<Vec<(String, String)>, BoundsRefusal> {
    let mut permitted = Vec::new();
    for name in [header::CONTENT_TYPE, header::ACCEPT] {
        let Some(value) = headers.get(&name) else {
            continue;
        };
        let value = value.to_str().map_err(|_| BoundsRefusal::InvalidHeader)?;
        if value.len() > MAX_SERVICE_HEADER_VALUE_BYTES
            || value.chars().any(|character| character.is_control())
        {
            return Err(BoundsRefusal::InvalidHeader);
        }
        permitted.push((name.as_str().to_ascii_lowercase(), value.to_string()));
    }
    Ok(permitted)
}
