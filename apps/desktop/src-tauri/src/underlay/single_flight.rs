use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;

pub struct SingleFlight(AtomicBool);

impl SingleFlight {
    pub const fn new() -> Self {
        Self(AtomicBool::new(false))
    }

    pub fn spawn(&'static self, work: impl FnOnce() + Send + 'static) -> bool {
        if self.0.swap(true, Ordering::AcqRel) {
            return false;
        }
        thread::spawn(move || {
            work();
            self.0.store(false, Ordering::Release);
        });
        true
    }
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc::channel;
    use std::time::Duration;

    use super::*;

    #[test]
    fn runs_one_job_at_a_time_and_accepts_the_next_when_done() {
        static FLIGHT: SingleFlight = SingleFlight::new();
        let (release, wait) = channel::<()>();
        let (finished, done) = channel();

        assert!(FLIGHT.spawn(move || {
            let _ = wait.recv();
            let _ = finished.send(());
        }));
        assert!(!FLIGHT.spawn(|| panic!("a second job must not start")));

        release.send(()).unwrap();
        done.recv_timeout(Duration::from_secs(1)).unwrap();
        let (ran, confirm) = channel();
        for _ in 0..100 {
            let ran = ran.clone();
            if FLIGHT.spawn(move || {
                let _ = ran.send(());
            }) {
                break;
            }
            thread::sleep(Duration::from_millis(10));
        }
        confirm.recv_timeout(Duration::from_secs(1)).unwrap();
    }
}
