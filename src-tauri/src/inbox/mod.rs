pub mod backup;
pub mod commands;
pub mod model;
pub mod storage;
pub mod transfer;
use std::{
    fs::{File, OpenOptions},
    io,
    os::fd::AsRawFd,
    os::unix::fs::OpenOptionsExt,
    path::Path,
    sync::Mutex,
};

pub struct Service {
    pub gate: Mutex<()>,
    _guard: File,
}
impl Service {
    pub fn new(data: &Path) -> io::Result<Self> {
        let guard = OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .custom_flags(libc::O_NOFOLLOW)
            .open(data.join("inbox.lock"))?;
        if unsafe { libc::flock(guard.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) } != 0 {
            let error = io::Error::last_os_error();
            if error.kind() == io::ErrorKind::WouldBlock {
                return Err(io::Error::new(
                    io::ErrorKind::WouldBlock,
                    "La boîte de réception est déjà ouverte par une autre instance d’ariane.",
                ));
            }
            return Err(error);
        }
        storage::db(data).map_err(io::Error::other)?;
        Ok(Self {
            gate: Mutex::new(()),
            _guard: guard,
        })
    }
}
#[cfg(test)]
mod tests;
