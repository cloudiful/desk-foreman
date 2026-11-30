//! PG-gated by design: every case is `#[ignore]` and the mandatory gate runs
//! `DF_ENV_TEST_DATABASE_URL="$TASK_PG_URL" cargo test -p
//! desk-foreman-runner-manager native_task_preparation -- --ignored
//! --test-threads=1`. A missing URL fails the run instead of silently passing.

#[cfg(test)]
#[path = "native_task_preparation/support.rs"]
pub(super) mod support;

#[cfg(test)]
#[path = "native_task_preparation/cases.rs"]
mod cases;
