//! The task UUID — not an environment generation — is the writer identity. A
//! generation is a fence, not an owner: it may advance while a task stays
//! active, and an `uncertain` task therefore keeps blocking new intents across
//! every generation until an operator resolves it.

use chrono::{DateTime, Utc};
use sqlx::FromRow;
use uuid::Uuid;

pub const NATIVE_TASK_ACTIVE_STATES: [&str; 7] = [
    "admitted",
    "preparing",
    "prepared",
    "starting",
    "running",
    "stopping",
    "uncertain",
];

pub const NATIVE_TASK_STATES: [&str; 8] = [
    "admitted",
    "preparing",
    "prepared",
    "starting",
    "running",
    "stopping",
    "uncertain",
    "released",
];

pub const NATIVE_TASK_TOKEN_MAX_BYTES: usize = 128;
pub const NATIVE_TASK_SUBJECT_MAX_BYTES: usize = 128;

#[derive(Clone, Debug, FromRow)]
pub struct NativeTask {
    pub task_id: Uuid,
    pub operation_token: String,
    pub environment_id: Uuid,
    pub application_id: i64,
    pub workspace_binding_id: i64,
    pub subject_external_user_id: String,
    pub target_generation: i64,
    pub assigned_manager_id: i64,
    pub state: String,
    pub container_generation: Option<i64>,
    pub prepare_job_id: Option<Uuid>,
    pub start_job_id: Option<Uuid>,
    pub stop_job_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub terminal_at: Option<DateTime<Utc>>,
}

impl NativeTask {
    pub fn is_active(&self) -> bool {
        NATIVE_TASK_ACTIVE_STATES.contains(&self.state.as_str())
    }

    pub fn is_released(&self) -> bool {
        self.state == "released"
    }
}

#[derive(Clone, Debug, FromRow)]
pub struct TaskEnvironment {
    pub environment_id: Uuid,
    pub application_id: i64,
    pub external_user_id: String,
    pub generation: i64,
    pub state: String,
    pub assigned_manager_id: Option<i64>,
    pub container_generation: Option<i64>,
    pub stop_proof_job_id: Option<Uuid>,
    pub stop_proof_generation: Option<i64>,
    pub active_native_task_id: Option<Uuid>,
}

#[derive(Clone, Debug, FromRow)]
pub struct TaskBinding {
    pub workspace_binding_id: i64,
    pub application_id: i64,
    pub external_user_id: String,
    pub workspace_key: String,
    pub is_active: bool,
    pub lifecycle_state: String,
    pub resource_kind: Option<String>,
    pub write_lease_owner: Option<String>,
}

impl TaskBinding {
    pub fn is_active_resource_workspace(&self) -> bool {
        self.is_active
            && self
                .resource_kind
                .as_deref()
                .is_some_and(|kind| !kind.trim().is_empty())
    }

    pub fn has_legacy_write_owner(&self) -> bool {
        self.write_lease_owner.is_some()
    }

    /// Only the live `active` state admits. `archived` and `resetting` block,
    /// and so does any state this build does not recognise: an unknown state
    /// must fail closed rather than be treated as usable.
    pub fn lifecycle_blocks_admission(&self) -> bool {
        self.lifecycle_state != "active"
    }
}

/// Why a task mutation was refused.
/// Closed and prose-free: each variant maps to one documented status, so a
/// refusal can never leak whether a foreign task, binding or proof exists.
#[derive(Debug)]
pub enum NativeTaskError {
    NotFound,
    /// The caller's generation fence does not match the stored generation.
    StaleGeneration,
    SubjectMismatch,
    BindingIneligible,
    BindingLifecycle,
    /// A legacy write lease owner is present, expired or not.
    LegacyOwnerPresent,
    TaskAlreadyActive,
    TokenConflict,
    UnresolvedBlockers,
    ManagerUnavailable,
    EnvironmentNotIdle,
    NoManagerAvailable,
    AlreadyReleased,
    ProofMismatch,
    /// A bounded input was missing or malformed.
    InvalidToken,
    Internal,
}

impl NativeTaskError {
    /// Stable, prose-free refusal code for logs and assertions.
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotFound => "not_found",
            Self::StaleGeneration => "stale_generation",
            Self::SubjectMismatch => "subject_mismatch",
            Self::BindingIneligible => "binding_ineligible",
            Self::BindingLifecycle => "binding_lifecycle",
            Self::LegacyOwnerPresent => "legacy_owner_present",
            Self::TaskAlreadyActive => "task_already_active",
            Self::TokenConflict => "token_conflict",
            Self::UnresolvedBlockers => "unresolved_blockers",
            Self::ManagerUnavailable => "manager_unavailable",
            Self::EnvironmentNotIdle => "environment_not_idle",
            Self::NoManagerAvailable => "no_manager_available",
            Self::AlreadyReleased => "already_released",
            Self::ProofMismatch => "proof_mismatch",
            Self::InvalidToken => "invalid_token",
            Self::Internal => "internal",
        }
    }
}

#[derive(Clone, Debug)]
pub struct NativeTaskRequest {
    pub task_id: Uuid,
    pub workspace_binding_id: i64,
    pub subject_external_user_id: String,
    pub expected_generation: i64,
    pub operation_token: String,
}

/// The stop proof a release requires, reduced to exactly what is checked.
#[derive(Clone, Debug, FromRow)]
pub struct TaskStopProof {
    pub job_id: Uuid,
    pub environment_id: Uuid,
    pub application_id: i64,
    pub assigned_manager_id: i64,
    pub job_kind: String,
    pub target_generation: i64,
    pub state: String,
    pub native_task_id: Option<Uuid>,
    pub result: Option<serde_json::Value>,
}

/// True when `token` is a usable bounded operation token.
pub fn task_token_is_valid(token: &str) -> bool {
    !token.trim().is_empty() && token.len() <= NATIVE_TASK_TOKEN_MAX_BYTES
}

/// True when `subject` is a usable bounded subject string.
pub fn task_subject_is_valid(subject: &str) -> bool {
    !subject.trim().is_empty() && subject.len() <= NATIVE_TASK_SUBJECT_MAX_BYTES
}

#[cfg(test)]
mod tests {
    use super::{
        NATIVE_TASK_ACTIVE_STATES, NATIVE_TASK_TOKEN_MAX_BYTES, TaskBinding, task_subject_is_valid,
        task_token_is_valid,
    };

    fn task_binding(kind: Option<&str>, active: bool) -> TaskBinding {
        TaskBinding {
            workspace_binding_id: 1,
            application_id: 1,
            external_user_id: "__resource__".to_string(),
            workspace_key: "artifact:one".to_string(),
            is_active: active,
            lifecycle_state: "active".to_string(),
            resource_kind: kind.map(str::to_string),
            write_lease_owner: None,
        }
    }

    #[test]
    fn generic_resource_predicate_requires_active_and_nonblank_kind() {
        assert!(task_binding(Some("artifact"), true).is_active_resource_workspace());
        assert!(!task_binding(Some("artifact"), false).is_active_resource_workspace());
        assert!(!task_binding(Some("   "), true).is_active_resource_workspace());
        assert!(!task_binding(None, true).is_active_resource_workspace());
    }

    #[test]
    fn the_active_state_set_matches_the_partial_unique_indexes() {
        assert_eq!(
            NATIVE_TASK_ACTIVE_STATES,
            [
                "admitted",
                "preparing",
                "prepared",
                "starting",
                "running",
                "stopping",
                "uncertain"
            ],
            "admission guards and the database indexes must agree on \"active\""
        );
        assert!(
            !NATIVE_TASK_ACTIVE_STATES.contains(&"released"),
            "a released task must free its environment and binding"
        );
    }

    #[test]
    fn operation_tokens_are_bounded_and_non_blank() {
        assert!(task_token_is_valid("op-1"));
        assert!(!task_token_is_valid(""));
        assert!(!task_token_is_valid("   "));
        assert!(!task_token_is_valid(
            &"t".repeat(NATIVE_TASK_TOKEN_MAX_BYTES + 1)
        ));
    }

    #[test]
    fn subject_strings_are_bounded_and_non_blank() {
        assert!(task_subject_is_valid("user-1"));
        assert!(!task_subject_is_valid(" "));
        assert!(!task_subject_is_valid(&"u".repeat(129)));
    }
}
