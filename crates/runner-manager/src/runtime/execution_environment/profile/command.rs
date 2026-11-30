//! Trusted container command parsing (issue 749 P1).

pub const MAX_COMMAND_ARGUMENTS: usize = 64;
pub const MAX_COMMAND_BYTES: usize = 16 * 1024;

/// Trusted process command as configured by the manager.
#[derive(Clone, Debug, Default)]
pub enum TrustedCommand {
    #[default]
    Unset,
    Invalid(String),
    Configured(Vec<String>),
}

/// Parse `RUNNER_EXECUTION_ENVIRONMENT_COMMAND` into a trusted command.
pub(crate) fn parse_trusted_command(raw: Option<&str>) -> TrustedCommand {
    let Some(raw) = raw.map(str::trim).filter(|value| !value.is_empty()) else {
        return TrustedCommand::Unset;
    };
    match serde_json::from_str::<Vec<String>>(raw) {
        Ok(argv) => validate_command_argv(argv),
        Err(_) => TrustedCommand::Invalid(String::from(
            "execution environment command (RUNNER_EXECUTION_ENVIRONMENT_COMMAND) must be a JSON array of string arguments",
        )),
    }
}

fn invalid_command(reason: &'static str) -> TrustedCommand {
    TrustedCommand::Invalid(format!(
        "execution environment command (RUNNER_EXECUTION_ENVIRONMENT_COMMAND) {reason}"
    ))
}

/// Validate a parsed argv. Element 0 must name a non-empty executable;
/// ordinary empty arguments after it stay valid, because a trusted command
/// may legitimately pass one.
fn validate_command_argv(argv: Vec<String>) -> TrustedCommand {
    if argv.is_empty() {
        return invalid_command("must not be an empty array");
    }
    if argv.len() > MAX_COMMAND_ARGUMENTS {
        return invalid_command("must not carry more arguments than the configured bound");
    }
    let total_bytes: usize = argv.iter().map(|argument| argument.len()).sum();
    if total_bytes > MAX_COMMAND_BYTES {
        return invalid_command("must not exceed the configured total size bound");
    }
    if argv.iter().any(|argument| argument.contains('\0')) {
        return invalid_command("must not contain NUL bytes");
    }
    if argv[0].is_empty() {
        return invalid_command("must name a non-empty executable");
    }
    TrustedCommand::Configured(argv)
}
