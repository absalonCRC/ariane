use crate::{error::Result, inbox::model::CaptureSource};
use serde::Deserialize;
use std::{
    collections::VecDeque,
    sync::{mpsc, Arc, Mutex, OnceLock},
};
use url::Url;

const MAX_IMAGE: usize = 512 * 1024;
const MAX_LABEL: usize = 1024;
const MAX_SESSIONS: usize = 8;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Target {
    Link,
    Application,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Permission {
    Accessibility,
    Screen,
}

pub fn url(value: &str) -> Option<Url> {
    if value.len() > 8192 || value.chars().any(char::is_control) {
        return None;
    }
    let mut url = Url::parse(value).ok()?;
    match url.scheme() {
        "http" | "https" if url.host_str().is_some() => {
            url.set_username("").ok()?;
            url.set_password(None).ok()?;
            Some(url)
        }
        "file"
            if url.to_file_path().is_ok() && url.query().is_none() && url.fragment().is_none() =>
        {
            Some(url)
        }
        _ => None,
    }
}

fn valid_bundle(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 255
        && value.starts_with(|c: char| c.is_ascii_alphanumeric())
        && value
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'-' | b'_'))
}

pub fn validate(source: &CaptureSource) -> Result<()> {
    let bad_label = |text: &str| {
        text.is_empty() || text.len() > MAX_LABEL || text.chars().any(char::is_control)
    };
    if bad_label(&source.application)
        || source.title.as_deref().is_some_and(bad_label)
        || source
            .bundle_id
            .as_deref()
            .is_some_and(|id| !valid_bundle(id))
        || source
            .url
            .as_deref()
            .is_some_and(|link| url(link).is_none())
        || source.screenshot.as_deref().is_some_and(|image| {
            image.len() > MAX_IMAGE
                || !image.starts_with("/9j/")
                || !image
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'+' | b'/' | b'='))
        })
    {
        return Err("Source de capture invalide ou trop volumineuse.".into());
    }
    Ok(())
}

#[derive(Default)]
pub struct Sessions(VecDeque<(String, Option<Pending>)>);

impl Sessions {
    pub fn begin(&mut self, pending: Option<Pending>) -> String {
        let id = uuid::Uuid::new_v4().to_string();
        if self.0.len() == MAX_SESSIONS {
            self.0.pop_front();
        }
        self.0.push_back((id.clone(), pending));
        id
    }

    pub fn latest(&self) -> Option<String> {
        self.0.back().map(|(id, _)| id.clone())
    }

    pub fn pending(&self, id: &str) -> Option<Pending> {
        self.0.iter().find(|(session, _)| session == id)?.1.clone()
    }
}

#[derive(Clone)]
pub struct Pending {
    fallback: CaptureSource,
    result: Arc<PendingResult>,
}

struct PendingResult {
    receive: Mutex<mpsc::Receiver<CaptureSource>>,
    resolved: OnceLock<CaptureSource>,
}

impl Pending {
    pub fn resolve(self) -> CaptureSource {
        self.result
            .resolved
            .get_or_init(|| {
                self.result
                    .receive
                    .lock()
                    .ok()
                    .and_then(|result| {
                        result
                            .recv_timeout(std::time::Duration::from_millis(1500))
                            .ok()
                    })
                    .unwrap_or(self.fallback)
            })
            .clone()
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use super::*;
    use crate::error::AppResult;
    use std::{
        ffi::{c_char, CStr, CString},
        process::Command,
    };

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Frontmost {
        pid: i32,
        application: String,
        bundle_id: String,
        window_id: u32,
    }

    #[derive(Deserialize, Default)]
    struct Detail {
        title: Option<String>,
        url: Option<String>,
        screenshot: Option<String>,
    }

    extern "C" {
        fn ariane_frontmost_source() -> *mut c_char;
        fn ariane_read_capture_source(
            pid: i32,
            bundle: *const c_char,
            window_id: u32,
        ) -> *mut c_char;
        fn ariane_source_permissions() -> u32;
    }

    fn decode<T: serde::de::DeserializeOwned>(pointer: *mut c_char) -> Option<T> {
        if pointer.is_null() {
            return None;
        }
        // The bridge uses strdup. Deserialize into owned fields before freeing the buffer.
        unsafe {
            let value = serde_json::from_slice(CStr::from_ptr(pointer).to_bytes()).ok();
            libc::free(pointer.cast());
            value
        }
    }

    fn label(value: &str) -> String {
        value
            .chars()
            .filter(|c| !c.is_control())
            .take(256)
            .collect::<String>()
            .trim()
            .to_owned()
    }

    pub fn snapshot() -> (i32, Option<Pending>) {
        // NSWorkspace is sampled on the main thread before the capture window takes focus.
        let Some(front) = decode::<Frontmost>(unsafe { ariane_frontmost_source() }) else {
            return (0, None);
        };
        let application = label(&front.application);
        if application.is_empty() {
            return (front.pid, None);
        }
        let fallback = CaptureSource {
            application,
            bundle_id: valid_bundle(&front.bundle_id).then_some(front.bundle_id),
            title: None,
            url: None,
            screenshot: None,
            has_screenshot: false,
        };
        let mut source = fallback.clone();
        let (send, receive) = mpsc::channel();
        let pid = front.pid;
        let window_id = front.window_id;
        if Some(pid) == i32::try_from(std::process::id()).ok() {
            let _ = send.send(source);
        } else {
            let _ = std::thread::Builder::new()
                .name("ariane-capture-source".into())
                .spawn(move || {
                    let bundle =
                        CString::new(source.bundle_id.as_deref().unwrap_or_default()).unwrap();
                    let detail = decode::<Detail>(unsafe {
                        ariane_read_capture_source(pid, bundle.as_ptr(), window_id)
                    })
                    .unwrap_or_default();
                    source.title = detail
                        .title
                        .map(|title| label(&title))
                        .filter(|title| !title.is_empty());
                    source.url = detail.url.as_deref().and_then(url).map(Into::into);
                    source.screenshot = detail.screenshot;
                    if validate(&source).is_ok() {
                        let _ = send.send(source);
                    }
                });
        }
        (
            pid,
            Some(Pending {
                fallback,
                result: Arc::new(PendingResult {
                    receive: Mutex::new(receive),
                    resolved: OnceLock::new(),
                }),
            }),
        )
    }

    pub fn permissions() -> serde_json::Value {
        let access = unsafe { ariane_source_permissions() };
        serde_json::json!({"accessibility": access & 1 != 0, "screen": access & 2 != 0})
    }

    pub fn settings(permission: Permission) -> Result<()> {
        let uri = match permission {
            Permission::Accessibility => {
                "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"
            }
            Permission::Screen => {
                "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
            }
        };
        launch(None, Some(uri)).map_err(|_| "Impossible d’ouvrir les réglages de macOS.".into())
    }

    fn launch(bundle: Option<&str>, destination: Option<&str>) -> Result<()> {
        let mut command = Command::new("/usr/bin/open");
        if let Some(bundle) = bundle {
            command.args(["-b", bundle]);
        }
        if let Some(destination) = destination {
            command.args(["--", destination]);
        }
        let status = command.output().app()?.status;
        if status.success() {
            Ok(())
        } else {
            Err("Impossible d’ouvrir la source de cette capture.".into())
        }
    }

    pub fn open(source: &CaptureSource, target: Target) -> Result<()> {
        let bundle = source.bundle_id.as_deref().filter(|id| valid_bundle(id));
        match target {
            Target::Application => launch(
                Some(bundle.ok_or("Application d’origine indisponible.")?),
                None,
            ),
            Target::Link => {
                let link = source
                    .url
                    .as_deref()
                    .and_then(url)
                    .ok_or("Lien d’origine indisponible.")?;
                if link.scheme() == "file" && !link.to_file_path().is_ok_and(|path| path.exists()) {
                    return Err("Le fichier d’origine est introuvable.".into());
                }
                if let Some(bundle) = bundle {
                    if launch(Some(bundle), Some(link.as_str())).is_ok() {
                        return Ok(());
                    }
                }
                launch(None, Some(link.as_str()))
            }
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod macos {
    use super::*;

    pub fn snapshot() -> (i32, Option<Pending>) {
        (0, None)
    }
    pub fn permissions() -> serde_json::Value {
        serde_json::json!({"accessibility":false,"screen":false})
    }
    pub fn settings(_: Permission) -> Result<()> {
        Err("Cette fonction est réservée à macOS.".into())
    }
    pub fn open(_: &CaptureSource, _: Target) -> Result<()> {
        Err("Cette fonction est réservée à macOS.".into())
    }
}

pub use macos::{open, permissions, settings, snapshot};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn source_links_allow_web_and_local_files_and_drop_url_credentials() {
        assert_eq!(
            url("https://user:password@example.test/article?q=mot#p2")
                .unwrap()
                .as_str(),
            "https://example.test/article?q=mot#p2",
        );
        assert!(url("file:///Volumes/Archive/texte%20de%20recette.md").is_some());
        for invalid in [
            "javascript:alert(0)",
            "x-apple.systempreferences:Privacy",
            "file://host/a",
            "file:///tmp/one#comment",
        ] {
            assert!(url(invalid).is_none());
        }
    }

    #[test]
    fn repeated_resolution_retains_the_original_snapshot() {
        let fallback = CaptureSource {
            application: "Safari".into(),
            bundle_id: Some("com.apple.Safari".into()),
            title: None,
            url: None,
            screenshot: None,
            has_screenshot: false,
        };
        let (send, receive) = mpsc::channel();
        let pending = Pending {
            fallback: fallback.clone(),
            result: Arc::new(PendingResult {
                receive: Mutex::new(receive),
                resolved: OnceLock::new(),
            }),
        };
        let mut sessions = Sessions::default();
        let invocation = sessions.begin(Some(pending));
        let latest = sessions.begin(None);
        assert_eq!(sessions.latest(), Some(latest));
        let enriched = CaptureSource {
            url: Some("https://example.test/article".into()),
            ..fallback
        };
        send.send(enriched.clone()).unwrap();
        assert_eq!(sessions.pending(&invocation).unwrap().resolve(), enriched);
        assert_eq!(sessions.pending(&invocation).unwrap().resolve(), enriched);
    }
}
