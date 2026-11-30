//! `ensure` uses a unique-index-safe insert with `ON CONFLICT DO NOTHING`
//! so concurrent callers converge on one row. `invalidate` uses an
//! owner-scoped atomic conditional update so a stale generation never
//! mutates. Static SQL lives under `src/sql/execution_environments/` and
//! is checked with `query_file_as!`.

use sqlx::PgPool;
use uuid::Uuid;

use super::types::{
    EXECUTION_ENVIRONMENT_INITIAL_STATE, ExecutionEnvironment, derive_state_volume_ref,
};

/// Outcome of an idempotent ensure.
#[derive(Debug)]
pub enum EnsureOutcome {
    Created(ExecutionEnvironment),
    Existing(ExecutionEnvironment),
    RuntimeConflict { current: ExecutionEnvironment },
}

#[derive(Debug)]
pub enum InvalidateOutcome {
    Invalidated(ExecutionEnvironment),
    Stale { current: ExecutionEnvironment },
    NotFound,
    NativeTaskActive,
}

pub(super) fn initial_state_for_scope(workspace_binding_id: Option<i64>) -> &'static str {
    if workspace_binding_id.is_some() {
        "absent"
    } else {
        EXECUTION_ENVIRONMENT_INITIAL_STATE
    }
}

/// Idempotent ensure for one `(application_id, external_user_id)` pair.
pub async fn ensure_execution_environment(
    pool: &PgPool,
    application_id: i64,
    external_user_id: &str,
    runtime_kind: &str,
) -> anyhow::Result<EnsureOutcome> {
    ensure_execution_environment_scoped(pool, application_id, external_user_id, runtime_kind, None)
        .await
}

/// Idempotent ensure for one `(application_id, external_user_id, workspace_binding_id)` identity.
pub async fn ensure_execution_environment_scoped(
    pool: &PgPool,
    application_id: i64,
    external_user_id: &str,
    runtime_kind: &str,
    workspace_binding_id: Option<i64>,
) -> anyhow::Result<EnsureOutcome> {
    if workspace_binding_id.is_some_and(|scope| scope <= 0) {
        anyhow::bail!("workspace binding id must be positive");
    }

    let external_user_id = external_user_id.trim().to_string();
    let runtime_kind = runtime_kind.trim().to_string();
    let environment_id = Uuid::new_v4();
    let state_volume_ref = derive_state_volume_ref(&environment_id);
    let initial_state = initial_state_for_scope(workspace_binding_id);

    let inserted: Option<ExecutionEnvironment> = sqlx::query_file_as!(
        ExecutionEnvironment,
        "src/sql/execution_environments/insert_execution_environment.sql",
        environment_id,
        application_id,
        external_user_id,
        runtime_kind,
        state_volume_ref,
        workspace_binding_id,
        initial_state,
    )
    .fetch_optional(pool)
    .await?;

    if let Some(row) = inserted {
        return Ok(EnsureOutcome::Created(row));
    }

    let current: Option<ExecutionEnvironment> = sqlx::query_file_as!(
        ExecutionEnvironment,
        "src/sql/execution_environments/find_execution_environment_by_identity.sql",
        application_id,
        external_user_id,
        workspace_binding_id,
    )
    .fetch_optional(pool)
    .await?;

    let Some(current) = current else {
        anyhow::bail!("execution environment vanished after upsert conflict");
    };

    if current.runtime_kind != runtime_kind {
        return Ok(EnsureOutcome::RuntimeConflict { current });
    }

    Ok(EnsureOutcome::Existing(current))
}

pub async fn find_execution_environment(
    pool: &PgPool,
    application_id: i64,
    environment_id: Uuid,
) -> anyhow::Result<Option<ExecutionEnvironment>> {
    sqlx::query_file_as!(
        ExecutionEnvironment,
        "src/sql/execution_environments/find_execution_environment_by_id.sql",
        environment_id,
        application_id,
    )
    .fetch_optional(pool)
    .await
    .map_err(Into::into)
}

pub async fn find_execution_environment_by_identity(
    pool: &PgPool,
    application_id: i64,
    external_user_id: &str,
) -> anyhow::Result<Option<ExecutionEnvironment>> {
    sqlx::query_file_as!(
        ExecutionEnvironment,
        "src/sql/execution_environments/find_execution_environment_by_identity.sql",
        application_id,
        external_user_id.trim(),
        None::<i64>,
    )
    .fetch_optional(pool)
    .await
    .map_err(Into::into)
}

/// Atomic owner-scoped invalidate.
pub async fn invalidate_execution_environment(
    pool: &PgPool,
    application_id: i64,
    environment_id: Uuid,
    expected_generation: i64,
) -> anyhow::Result<InvalidateOutcome> {
    let mut tx = pool.begin().await?;
    let active_task = sqlx::query_file_scalar!(
        "src/sql/execution_environments/lock_environment_for_invalidation.sql",
        environment_id,
        application_id,
    )
    .fetch_optional(&mut *tx)
    .await?
    .flatten();
    let Some(active_task) = active_task else {
        tx.commit().await?;
        return Ok(InvalidateOutcome::NotFound);
    };
    if active_task {
        tx.commit().await?;
        return Ok(InvalidateOutcome::NativeTaskActive);
    }

    let updated: Option<ExecutionEnvironment> = sqlx::query_file_as!(
        ExecutionEnvironment,
        "src/sql/execution_environments/invalidate_execution_environment.sql",
        environment_id,
        application_id,
        expected_generation,
    )
    .fetch_optional(&mut *tx)
    .await?;
    tx.commit().await?;

    if let Some(row) = updated {
        return Ok(InvalidateOutcome::Invalidated(row));
    }

    let current = find_execution_environment(pool, application_id, environment_id).await?;
    match current {
        None => Ok(InvalidateOutcome::NotFound),
        Some(current) => Ok(InvalidateOutcome::Stale { current }),
    }
}
