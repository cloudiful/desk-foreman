use super::BoundsRefusal;

pub const MAX_SERVICE_PATH_BYTES: usize = 1024;

/// Percent escapes are refused rather than decoded: a gateway that decoded
/// them would be guessing at what the caller meant, and a caller that needs
/// an escape can send the literal character the agent expects.
pub fn validated_path(raw: &str) -> Result<String, BoundsRefusal> {
    if raw.is_empty() || raw.len() > MAX_SERVICE_PATH_BYTES {
        return Err(BoundsRefusal::InvalidPath);
    }
    if raw.starts_with('/')
        || raw.contains('\\')
        || raw.contains('%')
        || raw.contains('?')
        || raw.contains('#')
    {
        return Err(BoundsRefusal::InvalidPath);
    }
    if raw.chars().any(|character| character.is_control()) {
        return Err(BoundsRefusal::InvalidPath);
    }
    if raw.contains("://") {
        return Err(BoundsRefusal::InvalidPath);
    }
    for segment in raw.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(BoundsRefusal::InvalidPath);
        }
    }
    Ok(raw.to_string())
}
