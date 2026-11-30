use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

use tokio::sync::watch;

#[derive(Clone, Debug, Default)]
pub struct ServiceCancelRegistry {
    inner: Arc<Mutex<HashMap<String, Vec<watch::Sender<bool>>>>>,
}

impl ServiceCancelRegistry {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Call only while holding the environment mutex and file reservation,
    /// after the barrier admitted the generation: a stop that commits first
    /// persists its generation under the same locks, so it either cancels
    /// this registration or the barrier refuses it before it registers.
    pub fn register(&self, environment_id: &str) -> watch::Receiver<bool> {
        let (sender, receiver) = watch::channel(false);
        let mut inner = self.inner.lock().expect("service cancel map poisoned");
        let senders = inner.entry(environment_id.to_string()).or_default();
        senders.retain(|sender| !sender.is_closed());
        senders.push(sender);
        receiver
    }

    pub fn cancel_environment(&self, environment_id: &str) -> usize {
        let senders = self
            .inner
            .lock()
            .expect("service cancel map poisoned")
            .remove(environment_id);
        let Some(senders) = senders else {
            return 0;
        };
        let mut woken = 0usize;
        for sender in senders {
            if sender.send(true).is_ok() {
                woken += 1;
            }
        }
        woken
    }
}
