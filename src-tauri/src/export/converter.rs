//! Both Pandoc stages run in an isolated group. Spool output to private
//! files so a full pipe can never block cancellation or keep a worker busy.
use crate::error::{AppResult, Result};
use std::{
    io::{Read, Seek},
    path::Path,
    process::{Child, Command, ExitStatus, Stdio},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};

const TIMEOUT: Duration = Duration::from_secs(15 * 60);
const CANCELLED: &str = "Export annulé.";
const TIMED_OUT: &str =
    "Le convertisseur ne répond plus. Réessayez ou exportez le texte en Markdown.";

pub(super) fn run(
    command: &mut Command,
    root: &Path,
    resources: &Path,
    cancel: &AtomicBool,
    stdout: Stdio,
) -> Result<()> {
    if cancel.load(Ordering::Relaxed) {
        return Err(CANCELLED.into());
    }
    let mut log = tempfile::tempfile_in(root).app()?;
    command
        .current_dir(root)
        .env("DYLD_LIBRARY_PATH", resources.join("engine"))
        .stdin(Stdio::null())
        .stdout(stdout)
        .stderr(log.try_clone().app()?);
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    let mut child = command.spawn().app()?;
    if wait(&mut child, cancel, TIMEOUT)?.success() {
        return Ok(());
    }
    log.rewind().app()?;
    let mut errors = Vec::new();
    log.take(32 * 1024).read_to_end(&mut errors).app()?;
    let detail = String::from_utf8_lossy(&errors);
    if detail.trim().is_empty() {
        Err("La conversion s’est interrompue. Réessayez ou exportez le texte en Markdown.".into())
    } else {
        Err(format!("Conversion impossible. {}", detail.trim()))
    }
}

fn wait(child: &mut Child, cancel: &AtomicBool, timeout: Duration) -> Result<ExitStatus> {
    let started = Instant::now();
    let error = loop {
        if cancel.load(Ordering::Relaxed) {
            break CANCELLED.to_owned();
        }
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status),
            Ok(None) => {}
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(e) => break e.to_string(),
        }
        if started.elapsed() >= timeout {
            break TIMED_OUT.to_owned();
        }
        std::thread::sleep(Duration::from_millis(50));
    };
    #[cfg(unix)]
    // The unreaped child is the leader of the group created in run(). Its
    // descendants (in particular Typst) may also hold the destination open.
    unsafe {
        libc::kill(-(child.id() as i32), libc::SIGKILL);
    }
    let _ = child.kill();
    let _ = child.wait();
    Err(error)
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::process::CommandExt;

    #[test]
    fn stalled_converter_is_reaped_on_timeout() {
        let mut child = Command::new("/bin/sleep")
            .arg("30")
            .process_group(0)
            .spawn()
            .unwrap();
        let err = wait(&mut child, &AtomicBool::new(false), Duration::ZERO).unwrap_err();
        assert_eq!(err, TIMED_OUT);
        assert!(child.try_wait().unwrap().is_some_and(|s| !s.success()));
    }
}
