use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::db::execution_environment_jobs::ExecutionEnvironmentJobResult;

pub const LIFECYCLE_STATE_STARTING: &str = "starting";
pub const LIFECYCLE_STATE_READY: &str = "ready";
pub const LIFECYCLE_STATE_STOPPING: &str = "stopping";
pub const LIFECYCLE_STATE_REPLACED: &str = "replaced";
pub const LIFECYCLE_STATE_UNCERTAIN: &str = "uncertain";

pub const LIFECYCLE_ENVIRONMENT_STATES: [&str; 7] = [
    "absent",
    "starting",
    "ready",
    "stopping",
    "replaced",
    "unreachable",
    "uncertain",
];

pub const SUPERSEDED_BY_STOP_PROOF_OUTCOME: &str = "superseded_by_stop_proof";

pub const ACCEPTED_CONFIRMED_STOP_STATES: [&str; 3] = ["absent", "exited", "dead"];

/// Identity only: the binding id and the caller's original lease owner. The
/// database revalidates both against the locked fresh binding row, so this
/// snapshot never authorizes by itself. No application id, path or secret
/// travels here.
#[derive(Clone, Debug)]
pub struct ScopeAuthority {
    pub workspace_binding_id: i64,
    pub lease_owner: String,
}

/// It carries the caller's authority and the runner seam used for the bounded
/// pre-intent session observation.
pub struct ScopedCall<'a> {
    pub authority: ScopeAuthority,
    pub runner: &'a dyn crate::runner::RunnerService,
}

/// The fences of one replacement request.
pub struct ReplaceRequest<'a> {
    pub expected_generation: i64,
    pub expected_container_generation: i64,
    pub expected_stop_job_id: Uuid,
    pub operation_token: &'a str,
}

#[derive(Clone, Debug, FromRow)]
pub struct LifecycleEnvironment {
    pub environment_id: Uuid,
    pub application_id: i64,
    pub external_user_id: String,
    pub runtime_kind: String,
    pub generation: i64,
    pub state: String,
    pub state_volume_ref: String,
    pub assigned_manager_id: Option<i64>,
    pub container_generation: Option<i64>,
    pub stop_proof_job_id: Option<Uuid>,
    pub stop_proof_generation: Option<i64>,
    pub last_active_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl LifecycleEnvironment {
    pub fn candidate(&self) -> Option<i64> {
        self.container_generation
    }

    pub fn is_bound(&self) -> bool {
        self.assigned_manager_id.is_some()
    }
}

/// One operation reference inside the lifecycle descriptor.
#[derive(Clone, Debug, Deserialize, Serialize, ToSchema, PartialEq, Eq)]
pub struct OperationDescriptor {
    pub job_id: Uuid,
    pub kind: String,
    pub state: String,
}

/// Public internal lifecycle descriptor. Async intent acknowledgment is not a
/// running or stop confirmation.
#[derive(Clone, Debug, Deserialize, Serialize, ToSchema, PartialEq, Eq)]
pub struct EnvironmentOperationDescriptor {
    pub environment_id: Uuid,
    pub generation: i64,
    pub state: String,
    pub operation: Option<OperationDescriptor>,
}

pub fn environment_descriptor(
    environment: &LifecycleEnvironment,
    operation: Option<&OperationDescriptor>,
) -> EnvironmentOperationDescriptor {
    EnvironmentOperationDescriptor {
        environment_id: environment.environment_id,
        generation: environment.generation,
        state: environment.state.clone(),
        operation: operation.cloned(),
    }
}

pub fn operation_descriptor(job_id: Uuid, kind: &str, state: &str) -> OperationDescriptor {
    OperationDescriptor {
        job_id,
        kind: kind.to_string(),
        state: state.to_string(),
    }
}

pub fn confirmed_stop_state(result: Option<&serde_json::Value>) -> Option<String> {
    let value = result?;
    let parsed: ExecutionEnvironmentJobResult = serde_json::from_value(value.clone()).ok()?;
    if parsed.outcome != "stop_confirmed" || parsed.confirmed != Some(true) {
        return None;
    }
    let state = parsed.observed_state?;
    ACCEPTED_CONFIRMED_STOP_STATES
        .contains(&state.as_str())
        .then_some(state)
}

pub fn ensure_running_result(result: Option<&serde_json::Value>) -> bool {
    let Some(value) = result else {
        return false;
    };
    let Ok(parsed) = serde_json::from_value::<ExecutionEnvironmentJobResult>(value.clone()) else {
        return false;
    };
    parsed.outcome == "ensure_running"
        && parsed
            .observed_state
            .as_deref()
            .is_some_and(|state| state == "running")
}

pub fn lifecycle_state_is_valid(state: &str) -> bool {
    LIFECYCLE_ENVIRONMENT_STATES.contains(&state)
}

pub fn superseded_result() -> ExecutionEnvironmentJobResult {
    ExecutionEnvironmentJobResult {
        outcome: SUPERSEDED_BY_STOP_PROOF_OUTCOME.to_string(),
        observed_state: None,
        confirmed: None,
        preparation_quiescent: None,
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn lifecycle_states_are_checked_values() {
        for state in LIFECYCLE_ENVIRONMENT_STATES {
            assert!(lifecycle_state_is_valid(state), "{state} must be valid");
        }
        assert!(lifecycle_state_is_valid("uncertain"));
        for state in ["running", "STARTING", "stopped", ""] {
            assert!(
                !lifecycle_state_is_valid(state),
                "state {state} must be rejected"
            );
        }
    }

    #[test]
    fn confirmed_stop_state_accepts_only_positive_quiescence() {
        for state in ACCEPTED_CONFIRMED_STOP_STATES {
            let value = json!({
                "outcome": "stop_confirmed",
                "observed_state": state,
                "confirmed": true,
            });
            assert_eq!(
                confirmed_stop_state(Some(&value)).as_deref(),
                Some(state),
                "{state} must confirm"
            );
        }
        let removed = json!({
            "outcome": "stop_confirmed",
            "observed_state": "removed",
            "confirmed": true,
        });
        assert_eq!(confirmed_stop_state(Some(&removed)), None);
        let unconfirmed = json!({
            "outcome": "stop_unconfirmed",
            "observed_state": "running",
            "confirmed": false,
        });
        assert_eq!(confirmed_stop_state(Some(&unconfirmed)), None);
        assert_eq!(confirmed_stop_state(None), None);
    }

    #[test]
    fn ensure_running_result_requires_explicit_running() {
        let running = json!({
            "outcome": "ensure_running",
            "observed_state": "running",
        });
        assert!(ensure_running_result(Some(&running)));
        let not_running = json!({
            "outcome": "ensure_running",
            "observed_state": "exited",
        });
        assert!(!ensure_running_result(Some(&not_running)));
        let uncertain = json!({
            "outcome": "ensure_uncertain",
        });
        assert!(!ensure_running_result(Some(&uncertain)));
        assert!(!ensure_running_result(None));
    }

    #[test]
    fn superseded_result_is_never_a_success() {
        let result = superseded_result();
        assert_eq!(result.outcome, SUPERSEDED_BY_STOP_PROOF_OUTCOME);
        assert!(result.confirmed.is_none());
        assert!(result.observed_state.is_none());
        assert!(!ensure_running_result(Some(
            &serde_json::to_value(&result).unwrap()
        )));
    }
}
