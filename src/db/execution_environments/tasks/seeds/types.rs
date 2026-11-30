use sqlx::FromRow;
use uuid::Uuid;

pub use runner_protocol::{
    MAX_SEED_CONTENT_BYTES, MAX_SEED_ENTRIES, MAX_SEED_PATH_BYTES, MAX_SEED_TOTAL_BYTES,
};

pub type SeedFile = runner_protocol::SourceSeedSnapshotFile;

pub type SeedPlan = runner_protocol::SeedBundle;

/// Why a seed request was refused by content rules.
pub type SeedBoundsError = runner_protocol::SeedBundleError;

#[derive(Clone, Debug)]
pub struct SeedDescriptor {
    pub task_id: Uuid,
    pub manifest_sha256: String,
    pub file_count: u32,
    pub total_bytes: u32,
}

#[derive(Clone, Debug)]
pub struct SeedContent {
    pub task_id: Uuid,
    pub manifest_sha256: String,
    pub file_count: u32,
    pub total_bytes: u32,
    pub files: Vec<SeedFile>,
}

#[derive(Clone, Debug, FromRow)]
pub(super) struct TaskSeedRow {
    pub(super) task_id: Uuid,
    pub(super) manifest_sha256: String,
    pub(super) file_count: i64,
    pub(super) total_bytes: i64,
}

impl TaskSeedRow {
    pub(super) fn into_descriptor(self) -> SeedDescriptor {
        SeedDescriptor {
            task_id: self.task_id,
            manifest_sha256: self.manifest_sha256,
            file_count: u32::try_from(self.file_count).unwrap_or_default(),
            total_bytes: u32::try_from(self.total_bytes).unwrap_or_default(),
        }
    }
}

/// Why a seed mutation was refused against stored state.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SeedError {
    NotFound,
    /// The caller's generation fence does not match the stored generation.
    StaleGeneration,
    TaskNotAdmitted,
    CandidatePresent,
    JobReferencePresent,
    BindingIneligible,
    DifferentContent,
    Internal,
}

impl SeedError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotFound => "not_found",
            Self::StaleGeneration => "stale_generation",
            Self::TaskNotAdmitted => "task_not_admitted",
            Self::CandidatePresent => "candidate_present",
            Self::JobReferencePresent => "job_reference_present",
            Self::BindingIneligible => "binding_ineligible",
            Self::DifferentContent => "different_content",
            Self::Internal => "internal",
        }
    }
}

pub(super) fn internal(error: impl std::fmt::Display) -> SeedError {
    tracing::error!(error = %error, "native task seed persistence failed");
    SeedError::Internal
}
