//! The facade never owns a transaction. Every operation borrows the
//! transaction of the caller, so the domain write and the task write commit
//! or roll back together. The facade never reads the domain through another
//! connection and never exposes library types to the callers.

use std::collections::BTreeMap;
use std::time::Duration;

use serde_json::{Value, json};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use cloudiful_tasks::{
    Attempt, AttemptStatus, ClaimRequest, Completion, EnqueueRequest, Failure, FailureReport,
    Queue, RecoveryRequest, RetryPolicy, Task, TaskId, TaskKind, TaskStatus, WorkerConfig,
};

use crate::db::execution_environment_jobs::EXECUTION_ENVIRONMENT_JOB_KINDS;

pub const TASK_NAMESPACE: &str = "desk-foreman";

/// Lease time to live of a claimed task, in seconds.
pub const TASK_LEASE_TTL_SECS: u64 = 360;

/// Prefix of the stable idempotency key of one domain job.
const TASK_KEY_PREFIX: &str = "environment-job:";

pub const DISPOSITION_SUCCEEDED: &str = "domain_succeeded";

pub const DISPOSITION_FAILED: &str = "domain_failed";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JobDisposition {
    Succeeded,
    Failed,
}

impl JobDisposition {
    pub fn for_state(state: &str) -> Self {
        if state == "succeeded" {
            Self::Succeeded
        } else {
            Self::Failed
        }
    }

    pub fn code(self) -> &'static str {
        match self {
            Self::Succeeded => DISPOSITION_SUCCEEDED,
            Self::Failed => DISPOSITION_FAILED,
        }
    }

    fn accepts(self, status: TaskStatus) -> bool {
        match self {
            Self::Succeeded => status == TaskStatus::Succeeded,
            Self::Failed => matches!(status, TaskStatus::Failed | TaskStatus::Cancelled),
        }
    }
}

/// The stable idempotency key of one domain job.
pub fn task_key(job_id: Uuid) -> String {
    format!("{TASK_KEY_PREFIX}{job_id}")
}

pub fn worker_id(job_id: Uuid, manager_id: i64) -> String {
    format!("desk-foreman:manager:{manager_id}:job:{job_id}")
}

fn kind_matches(kind: &str, expected_kind: &str) -> bool {
    kind == expected_kind
}

fn payload_matches(payload: &Value, job_id: Uuid) -> bool {
    *payload == json!({ "job_id": job_id })
}

/// Whether a task carries the exact idempotency key of the lookup.
fn carries_key(task_key: Option<&str>, key: &str) -> bool {
    task_key == Some(key)
}

struct Queues {
    by_kind: BTreeMap<String, Queue>,
}

impl Queues {
    fn queue(&self, job_kind: &str) -> anyhow::Result<&Queue> {
        self.by_kind.get(job_kind).ok_or_else(|| {
            anyhow::anyhow!("environment job kind `{job_kind}` has no durable task queue")
        })
    }

    /// The lookup is bounded to the five known queues of the namespace. Each
    /// match keeps the kind of the queue that returned it, so a task of another
    /// queue never passes for the task of the expected kind. A task whose own
    /// key differs from the requested key is not a match: the lookup reports
    /// the tasks of the exact key only.
    async fn find_matches(
        &self,
        tx: &mut Transaction<'_, Postgres>,
        key: &str,
    ) -> anyhow::Result<Vec<QueueMatch>> {
        let mut matches = Vec::new();
        for kind in EXECUTION_ENVIRONMENT_JOB_KINDS {
            let queue = self.queue(kind)?;
            let tasks = queue
                .get_by_idempotency_key_in(&mut *tx, &[key])
                .await
                .map_err(|error| anyhow::anyhow!("durable task lookup failed: {error}"))?;
            for task in tasks {
                if !carries_key(task.idempotency_key(), key) {
                    continue;
                }
                matches.push(QueueMatch {
                    kind: (*kind).to_string(),
                    task,
                });
            }
        }
        Ok(matches)
    }
}

struct QueueMatch {
    kind: String,
    task: Task,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MatchRelation {
    Compatible,
    Foreign,
}

fn classify_match(found_kind: &str, expected_kind: Option<&str>) -> MatchRelation {
    match expected_kind {
        Some(expected_kind) if expected_kind != found_kind => MatchRelation::Foreign,
        _ => MatchRelation::Compatible,
    }
}

fn validate_task_identity(job_id: Uuid, queue_kind: &str, task: &Task) -> anyhow::Result<()> {
    if !kind_matches(task.kind().as_str(), queue_kind) {
        anyhow::bail!("the durable task of job {job_id} has a different kind");
    }
    if !payload_matches(task.payload(), job_id) {
        anyhow::bail!("the durable task of job {job_id} carries a different payload");
    }
    Ok(())
}

/// The runtime is required: an application state without an initialized runtime
/// refuses every claim and every settlement instead of running a job without a
/// durable trace.
pub struct TaskRuntime {
    pool: PgPool,
    queues: tokio::sync::OnceCell<Queues>,
}

impl TaskRuntime {
    pub fn new(pool: PgPool) -> Self {
        Self {
            pool,
            queues: tokio::sync::OnceCell::new(),
        }
    }

    /// The call is idempotent: the handles are opened once and reused.
    pub async fn initialize(&self) -> anyhow::Result<()> {
        self.queues
            .get_or_try_init(|| async {
                let db = sea_orm::DatabaseConnection::from(self.pool.clone());
                cloudiful_tasks::migrate(&db)
                    .await
                    .map_err(|error| anyhow::anyhow!("durable task migration failed: {error}"))?;
                let config = WorkerConfig {
                    lease_ttl: Duration::from_secs(TASK_LEASE_TTL_SECS),
                    ..WorkerConfig::default()
                };
                let mut by_kind = BTreeMap::new();
                for kind in EXECUTION_ENVIRONMENT_JOB_KINDS {
                    let queue = Queue::open(db.clone(), TASK_NAMESPACE, kind, &config)
                        .await
                        .map_err(|error| {
                            anyhow::anyhow!("durable task queue `{kind}` is unavailable: {error}")
                        })?;
                    by_kind.insert(kind.to_string(), queue);
                }
                Ok::<Queues, anyhow::Error>(Queues { by_kind })
            })
            .await?;
        Ok(())
    }

    pub fn is_initialized(&self) -> bool {
        self.queues.initialized()
    }

    async fn queues(&self) -> anyhow::Result<&Queues> {
        self.queues
            .get()
            .ok_or_else(|| anyhow::anyhow!("the durable task runtime is not initialized"))
    }

    /// The task is enqueued and claimed by its exact identity inside the
    /// transaction of the caller. A claim that the library refuses rolls the
    /// domain claim back: a claimed domain job always owns a claimed task.
    pub async fn track_claim(
        &self,
        tx: &mut Transaction<'_, Postgres>,
        job_id: Uuid,
        job_kind: &str,
        manager_id: i64,
    ) -> anyhow::Result<()> {
        let queues = self.queues().await?;
        let queue = queues.queue(job_kind)?;
        let key = task_key(job_id);
        let matches = queues.find_matches(&mut *tx, &key).await?;
        if matches.len() > 1 {
            anyhow::bail!("job {job_id} owns more than one durable task");
        }
        if let Some(found) = matches.first() {
            if classify_match(&found.kind, Some(job_kind)) == MatchRelation::Foreign {
                anyhow::bail!("the durable task of job {job_id} belongs to another queue");
            }
            validate_task_identity(job_id, &found.kind, &found.task)?;
        }
        let request = EnqueueRequest::new(
            TaskKind::new(job_kind)
                .map_err(|error| anyhow::anyhow!("invalid environment job kind: {error}"))?,
            json!({ "job_id": job_id }),
        )
        .with_idempotency_key(task_key(job_id))
        .map_err(|error| anyhow::anyhow!("invalid durable task key: {error}"))?
        .with_retry_policy(RetryPolicy::none());

        let outcomes = queue
            .enqueue_in(&mut *tx, &[request])
            .await
            .map_err(|error| anyhow::anyhow!("durable task enqueue failed: {error}"))?;
        let outcome = outcomes
            .into_iter()
            .next()
            .ok_or_else(|| anyhow::anyhow!("durable task enqueue returned no outcome"))?;
        let outcome = outcome
            .map_err(|error| anyhow::anyhow!("durable task enqueue was refused: {error}"))?;
        let task = outcome.into_task();
        if !kind_matches(task.kind().as_str(), job_kind) {
            anyhow::bail!("the durable task of job {job_id} has a different kind");
        }

        let task_ids = [task.id()];
        let worker = worker_id(job_id, manager_id);
        let claim_request = ClaimRequest::new(&worker, 1).with_task_ids(&task_ids);
        let claims = queue
            .claim_in(&mut *tx, &claim_request)
            .await
            .map_err(|error| anyhow::anyhow!("durable task claim failed: {error}"))?;
        let claim = claims.into_iter().next().ok_or_else(|| {
            anyhow::anyhow!("the durable task of job {job_id} could not be claimed")
        })?;
        if claim.task().id() != task.id() {
            anyhow::bail!("the durable task of job {job_id} was claimed as another task");
        }
        Ok(())
    }

    pub async fn settle(
        &self,
        tx: &mut Transaction<'_, Postgres>,
        job_id: Uuid,
        job_kind: Option<&str>,
        disposition: JobDisposition,
    ) -> anyhow::Result<()> {
        let queues = self.queues().await?;
        let key = task_key(job_id);
        let matches = queues.find_matches(&mut *tx, &key).await?;
        if matches.len() > 1 {
            anyhow::bail!("job {job_id} owns more than one durable task");
        }
        let Some(found) = matches.first() else {
            return Ok(());
        };
        if classify_match(&found.kind, job_kind) == MatchRelation::Foreign {
            anyhow::bail!("the durable task of job {job_id} belongs to another queue");
        }
        validate_task_identity(job_id, &found.kind, &found.task)?;

        let queue = queues.queue(&found.kind)?;
        let scope_kind = found.kind.clone();
        let task = &found.task;

        let status = task.status();
        if status.is_terminal() {
            if disposition.accepts(status) {
                return Ok(());
            }
            anyhow::bail!("the durable task of job {job_id} is terminal in an incompatible state");
        }
        if status != TaskStatus::Running {
            anyhow::bail!("the durable task of job {job_id} is not running");
        }

        let attempt = latest_attempt(queue, &mut *tx, task).await?;
        let settled = match disposition {
            JobDisposition::Succeeded => {
                let completions = [Completion::new(&attempt, None)];
                queue.complete_in(&mut *tx, &completions).await
            }
            JobDisposition::Failed => {
                let failure = Failure::permanent(Some(json!({
                    "disposition": disposition.code(),
                })));
                let failures = [FailureReport::new(&attempt, &failure)];
                queue.fail_in(&mut *tx, &failures).await
            }
        };
        let settled = match settled {
            Ok(settled) => settled,
            Err(error) => {
                return Err(anyhow::anyhow!("durable task settlement failed: {error}"));
            }
        };
        let settled = settled
            .into_iter()
            .next()
            .ok_or_else(|| anyhow::anyhow!("durable task settlement returned no outcome"))?;
        match settled {
            Ok(task) => {
                if !disposition.accepts(task.status()) {
                    anyhow::bail!(
                        "the durable task of job {job_id} sealed an incompatible terminal state"
                    );
                }
                Ok(())
            }
            Err(cloudiful_tasks::Error::LeaseLost { .. }) => {
                recover_and_verify(
                    queue,
                    &mut *tx,
                    &key,
                    job_id,
                    &scope_kind,
                    task.id(),
                    disposition,
                )
                .await
            }
            Err(error) => Err(anyhow::anyhow!("durable task settlement failed: {error}")),
        }
    }
}

async fn latest_attempt(
    queue: &Queue,
    tx: &mut Transaction<'_, Postgres>,
    task: &Task,
) -> anyhow::Result<Attempt> {
    let task_ids = [task.id()];
    let attempts = queue
        .attempts_in(tx, &task_ids, 1)
        .await
        .map_err(|error| anyhow::anyhow!("durable task attempts are unavailable: {error}"))?;
    let attempt = attempts
        .iter()
        .find(|attempt| attempt.task_id() == task.id())
        .ok_or_else(|| anyhow::anyhow!("the durable task of a claimed job has no attempt"))?;
    if attempt.status() != AttemptStatus::Running {
        anyhow::bail!("the durable task of a claimed job has no running attempt");
    }
    Ok(attempt.clone())
}

/// Recovers an expired lease and verifies that a compatible terminal exists.
async fn recover_and_verify(
    queue: &Queue,
    tx: &mut Transaction<'_, Postgres>,
    key: &str,
    job_id: Uuid,
    scope_kind: &str,
    task_id: TaskId,
    disposition: JobDisposition,
) -> anyhow::Result<()> {
    let task_ids = [task_id];
    let recovery = RecoveryRequest::new(1).with_task_ids(&task_ids);
    let recovered = queue
        .recover_expired_in(&mut *tx, &recovery)
        .await
        .map_err(|error| anyhow::anyhow!("durable task recovery failed: {error}"))?;
    for task in &recovered {
        if task.id() != task_id {
            anyhow::bail!("the durable task recovery of job {job_id} sealed another task");
        }
    }

    let tasks = queue
        .get_by_idempotency_key_in(tx, &[key])
        .await
        .map_err(|error| anyhow::anyhow!("durable task lookup failed: {error}"))?;
    let mut matching = tasks
        .into_iter()
        .filter(|task| carries_key(task.idempotency_key(), key));
    let task = matching
        .next()
        .ok_or_else(|| anyhow::anyhow!("the durable task of job {job_id} disappeared"))?;
    if matching.next().is_some() {
        anyhow::bail!("the durable task of job {job_id} exists more than once");
    }
    if task.id() != task_id {
        anyhow::bail!("the durable task of job {job_id} was replaced by another task");
    }
    validate_task_identity(job_id, scope_kind, &task)?;
    if !task.status().is_terminal() {
        anyhow::bail!("the durable task of job {job_id} lost its lease without a terminal state");
    }
    if !disposition.accepts(task.status()) {
        anyhow::bail!("the durable task of job {job_id} sealed an incompatible terminal state");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_task_key_is_stable_and_names_the_job() {
        let job_id = Uuid::parse_str("11111111-2222-3333-4444-555555555555").unwrap();
        assert_eq!(
            task_key(job_id),
            "environment-job:11111111-2222-3333-4444-555555555555"
        );
    }

    #[test]
    fn a_cancelled_task_is_never_a_business_success() {
        assert!(JobDisposition::Failed.accepts(TaskStatus::Failed));
        assert!(JobDisposition::Failed.accepts(TaskStatus::Cancelled));
        assert!(!JobDisposition::Succeeded.accepts(TaskStatus::Cancelled));
        assert!(JobDisposition::Succeeded.accepts(TaskStatus::Succeeded));
        assert!(!JobDisposition::Failed.accepts(TaskStatus::Succeeded));
        assert!(!JobDisposition::Failed.accepts(TaskStatus::Running));
    }

    #[test]
    fn only_the_exact_key_accepts_the_task() {
        let key = "environment-job:11111111-2222-3333-4444-555555555555";
        assert!(carries_key(Some(key), key));
        assert!(!carries_key(None, key));
        assert!(!carries_key(Some("environment-job:other"), key));
    }

    #[test]
    fn only_the_kind_of_the_scope_accepts_the_task() {
        assert!(kind_matches("export_native_task", "export_native_task"));
        assert!(!kind_matches("export_native_task", "ensure_environment"));
        assert!(!kind_matches("ensure_environment", "export_native_task"));
    }

    #[test]
    fn only_the_payload_of_the_job_accepts_the_task() {
        let job_id = Uuid::parse_str("11111111-2222-3333-4444-555555555555").unwrap();
        let other_job_id = Uuid::parse_str("99999999-2222-3333-4444-555555555555").unwrap();
        assert!(payload_matches(&json!({ "job_id": job_id }), job_id));
        assert!(!payload_matches(&json!({ "job_id": other_job_id }), job_id));
        assert!(!payload_matches(
            &json!({ "job_id": job_id, "extra": true }),
            job_id
        ));
    }

    #[test]
    fn a_task_of_another_queue_is_never_the_task_of_the_job() {
        assert_eq!(
            classify_match("ensure", Some("ensure")),
            MatchRelation::Compatible
        );
        assert_eq!(classify_match("ensure", None), MatchRelation::Compatible);
        assert_eq!(
            classify_match("ensure", Some("stop")),
            MatchRelation::Foreign
        );
        assert_eq!(
            classify_match("stop", Some("ensure")),
            MatchRelation::Foreign
        );
    }
}
