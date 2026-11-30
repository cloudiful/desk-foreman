use uuid::Uuid;

/// Why a preparation was refused.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PrepareError {
    NotFound,
    /// The caller's generation fence does not match the stored generation.
    StaleGeneration,
    TaskNotAdmitted,
    BindingIneligible,
    SubjectMismatch,
    SeedMissing,
    EnvironmentNotIdle,
    ManagerUnavailable,
    UnresolvedBlockers,
    TokenConflict,
    Internal,
}

impl PrepareError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotFound => "not_found",
            Self::StaleGeneration => "stale_generation",
            Self::TaskNotAdmitted => "task_not_admitted",
            Self::BindingIneligible => "binding_ineligible",
            Self::SubjectMismatch => "subject_mismatch",
            Self::SeedMissing => "seed_missing",
            Self::EnvironmentNotIdle => "environment_not_idle",
            Self::ManagerUnavailable => "manager_unavailable",
            Self::UnresolvedBlockers => "unresolved_blockers",
            Self::TokenConflict => "token_conflict",
            Self::Internal => "internal",
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PreparationDescriptor {
    pub task_id: Uuid,
    pub task_state: String,
    pub job_id: Uuid,
    pub job_state: String,
    pub target_generation: i64,
    pub active: bool,
    pub released: bool,
}

#[derive(Clone, Debug)]
pub struct PrepareRequest {
    pub expected_generation: i64,
    pub operation_token: String,
}

pub(super) fn internal(error: impl std::fmt::Display) -> PrepareError {
    tracing::error!(error = %error, "native task preparation persistence failed");
    PrepareError::Internal
}
