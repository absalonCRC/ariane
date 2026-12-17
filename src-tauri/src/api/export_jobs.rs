use crate::error::Result;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex, Weak,
};

struct Active {
    id: Option<String>,
    cancel: Weak<AtomicBool>,
}

/// The dispatch future owns the cancellation flag while waiting for admission,
/// then transfers it to the worker. Errors and dropped futures free the slot.
#[derive(Default)]
pub(crate) struct ExportJobs(Mutex<Option<Active>>);

impl ExportJobs {
    pub fn reserve(&self, id: Option<&str>) -> Result<Arc<AtomicBool>> {
        let mut active = self.0.lock().map_err(|e| e.to_string())?;
        if active
            .as_ref()
            .and_then(|job| job.cancel.upgrade())
            .is_some()
        {
            return Err("Un export est déjà en cours.".into());
        }
        let cancel = Arc::new(AtomicBool::new(false));
        *active = Some(Active {
            id: id.map(str::to_owned),
            cancel: Arc::downgrade(&cancel),
        });
        Ok(cancel)
    }

    pub fn flag(&self, id: Option<&str>) -> Result<Option<Arc<AtomicBool>>> {
        let active = self.0.lock().map_err(|e| e.to_string())?;
        Ok(active
            .as_ref()
            .filter(|job| job.id.as_deref() == id)
            .and_then(|job| job.cancel.upgrade()))
    }

    pub fn cancel(&self, id: Option<&str>) -> Result<bool> {
        let Some(flag) = self.flag(id)? else {
            return Ok(false);
        };
        flag.store(true, Ordering::Relaxed);
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cancellation_survives_queueing_and_cannot_reach_the_next_export() {
        let jobs = ExportJobs::default();
        let first = jobs.reserve(Some("a")).unwrap();
        assert!(jobs.reserve(Some("b")).is_err());
        assert!(!jobs.cancel(Some("b")).unwrap());
        assert!(jobs.cancel(Some("a")).unwrap());
        assert!(jobs
            .flag(Some("a"))
            .unwrap()
            .unwrap()
            .load(Ordering::Relaxed));
        drop(first);
        let next = jobs.reserve(Some("b")).unwrap();
        assert!(!jobs.cancel(Some("a")).unwrap());
        assert!(!jobs.cancel(None).unwrap());
        assert!(!next.load(Ordering::Relaxed));
        drop(next);
        assert!(jobs.flag(Some("b")).unwrap().is_none());
    }
}
