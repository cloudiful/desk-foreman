//! Atomic completion of durable native-task preparations (issue 753 P3r).

mod transaction;
mod writes;

use runner_protocol::NativeTaskPreparedResult;
use sqlx::PgPool;
use uuid::Uuid;

use crate::db::execution_environments::NativeTask;
use crate::db::task_runtime::TaskRuntime;

pub(crate) struct PreparationCompletion {
    pub manager_id: i64,
    pub job_id: Uuid,
    pub result: Option<NativeTaskPreparedResult>,
    pub failed: bool,
}

#[derive(Debug)]
pub(crate) enum PreparationCompletionOutcome {
    Prepared,
    /// The manager's failed preparation was atomically recorded as uncertain.
    Uncertain,
    Inconsistent(&'static str),
    NotFound,
    ForeignManager,
    NotCompletable,
}

pub(crate) async fn complete_native_task_preparation(
    pool: &PgPool,
    runtime: &TaskRuntime,
    completion: PreparationCompletion,
) -> anyhow::Result<PreparationCompletionOutcome> {
    transaction::complete(pool, runtime, completion).await
}

pub(crate) async fn mark_preparation_uncertain(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    application_id: i64,
    environment_id: Uuid,
    task_id: Uuid,
) -> anyhow::Result<Option<NativeTask>> {
    Ok(sqlx::query_file_as!(
        NativeTask,
        "src/sql/execution_environments/tasks/prepare/mark_linked_task_uncertain.sql",
        task_id,
        application_id,
        environment_id,
    )
    .fetch_optional(&mut **tx)
    .await?)
}
