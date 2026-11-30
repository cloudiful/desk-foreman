//! Thin module entry: everything a caller can influence is bounded and
//! checked before any database read and long before anything is opened on a
//! tunnel. The rules are pure functions over strings so each one is directly
//! testable and none of them can grow a hidden dependency on transport state.

pub mod body;
pub mod headers;
pub mod path;
pub mod query;

use axum::http::{HeaderMap, Method};

pub use body::declared_body_length;
pub use headers::{
    MAX_SERVICE_HEADER_VALUE_BYTES, header_entry, parse_header_entry, permitted_request_headers,
};
pub use path::validated_path;
pub use query::validated_query;

/// Methods the gateway relays. Anything else is refused before admission.
pub const RELAYED_METHODS: [Method; 7] = [
    Method::GET,
    Method::POST,
    Method::PUT,
    Method::PATCH,
    Method::DELETE,
    Method::HEAD,
    Method::OPTIONS,
];

/// One validated, bounded request description.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ServiceRequestBounds {
    /// Bounded relative path, without a leading slash.
    pub path: String,
    pub query: Option<String>,
    pub allowed_headers: Vec<(String, String)>,
    pub body_length: u64,
}

/// Why a request was refused before admission.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum BoundsRefusal {
    UnsupportedMethod,
    InvalidPath,
    InvalidQuery,
    InvalidHeader,
    InvalidBodyLength,
    BodyTooLarge,
}

/// Returns the bounded description rather than a boolean so the caller
/// cannot later forward something it did not check.
pub fn bounded_service_request(
    method: &Method,
    raw_path: &str,
    raw_query: Option<&str>,
    headers: &HeaderMap,
) -> Result<ServiceRequestBounds, BoundsRefusal> {
    if !RELAYED_METHODS.contains(method) {
        return Err(BoundsRefusal::UnsupportedMethod);
    }
    let path = validated_path(raw_path)?;
    let query = validated_query(raw_query)?;
    let allowed_headers = permitted_request_headers(headers)?;
    let body_length = declared_body_length(headers)?;
    Ok(ServiceRequestBounds {
        path,
        query,
        allowed_headers,
        body_length,
    })
}

#[cfg(test)]
mod tests;
