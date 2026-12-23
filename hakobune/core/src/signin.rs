//! Signing the desktop app in to Hitsu, through the browser: the app never sees a password, so any way of signing in
//! there works. The app listens on this computer only (127.0.0.1) and opens Hitsu's page with that port and a
//! challenge; after Allow the browser brings back a code, which only the app that knows the challenge's secret can
//! turn into a token (PKCE). The token is kept in the user's own folder on this computer, never in the data folder:
//! that one may be portable, copied or shared.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ring::{digest, rand::{SecureRandom, SystemRandom}};
use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    path::Path,
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};

const FILE: &str = "hitsu-token.json";
const MINUTES: Duration = Duration::from_secs(600);
static KEEPING: Mutex<()> = Mutex::new(());

/// The sign-in that is going on: its number, and how it ended.
static WAITING: Mutex<(u64, Option<Result<Value, String>>)> = Mutex::new((0, None));

fn waiting() -> std::sync::MutexGuard<'static, (u64, Option<Result<Value, String>>)> {
    WAITING.lock().unwrap_or_else(|p| p.into_inner())
}

fn random(n: usize) -> Result<String, String> {
    let mut b = vec![0; n];
    SystemRandom::new().fill(&mut b).map_err(|_| "this computer has no random numbers")?;
    Ok(URL_SAFE_NO_PAD.encode(b))
}

/// What to call this computer in Hitsu's list of signed-in devices.
fn computer() -> String {
    let said = std::env::var("COMPUTERNAME").ok().or_else(|| fs::read_to_string("/proc/sys/kernel/hostname").ok()).or_else(|| {
        let out = std::process::Command::new("hostname").output().ok()?;
        String::from_utf8(out.stdout).ok()
    });
    let name: String = said.unwrap_or_default().trim().trim_end_matches(".local").chars().filter(|c| c.is_alphanumeric() || "-_ ".contains(*c)).take(40).collect();
    if name.is_empty() { "a computer".into() } else { name }
}

fn encode(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

/// Begins, and returns the page to open. `finish` turns the code and the secret into the answer for the app.
pub fn begin(url: &str, finish: impl FnOnce(&str, &str) -> Result<Value, String> + Send + 'static) -> Result<String, String> {
    let (secret, state) = (random(48)?, random(24)?);
    let challenge = URL_SAFE_NO_PAD.encode(digest::digest(&digest::SHA256, secret.as_bytes()));
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| format!("this computer doesn't let Hakobune wait for the browser: {e}"))?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let page = format!("{url}/#app={port}.{challenge}.{state}.{}", encode(&computer()));
    let number = {
        let mut w = waiting();
        *w = (w.0 + 1, None);
        w.0
    };
    thread::spawn(move || {
        let began = Instant::now();
        let mut finish = Some(finish);
        loop {
            if waiting().0 != number {
                return;
            }
            if began.elapsed() > MINUTES {
                return end(number, Err("Nobody pressed Allow within 10 minutes.".into()));
            }
            let Ok((stream, _)) = listener.accept() else {
                thread::sleep(Duration::from_millis(80));
                continue;
            };
            let Some(line) = first_line(&stream) else { continue };
            let q = |k: &str| line.split_once('?').and_then(|(_, q)| q.split('&').find_map(|p| p.strip_prefix(k)?.strip_prefix('=')));
            // only the page this app opened knows the state
            if q("state") != Some(&state) {
                say(stream, "404 Not Found", "Nothing here", "");
                continue;
            }
            let Some(finish) = finish.take() else { return };
            let r = match q("code") {
                Some(code) => finish(code, &secret),
                None => Err("The sign-in was cancelled.".into()),
            };
            match &r {
                Ok(_) => say(stream, "200 OK", "Hakobune is connected", "This page can be closed."),
                Err(e) => say(stream, "200 OK", "Hakobune isn't connected", e),
            }
            return end(number, r);
        }
    });
    Ok(page)
}

fn end(number: u64, r: Result<Value, String>) {
    let mut w = waiting();
    if w.0 == number {
        w.1 = Some(r);
    }
}

/// How it ended, once; `null` while the browser is still busy with it.
pub fn ended() -> Result<Value, String> {
    waiting().1.take().unwrap_or(Ok(Value::Null))
}

pub fn stop() {
    let mut w = waiting();
    *w = (w.0 + 1, None);
}

fn first_line(mut s: &TcpStream) -> Option<String> {
    s.set_nonblocking(false).ok()?;
    s.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    s.set_write_timeout(Some(Duration::from_secs(5))).ok()?;
    let (mut all, mut b) = (Vec::new(), [0; 2048]);
    // the whole head is read, or the browser may see the connection as broken
    while !all.windows(4).any(|w| w == b"\r\n\r\n") && all.len() < 32_768 {
        match s.read(&mut b) {
            Ok(n) if n > 0 => all.extend_from_slice(&b[..n]),
            _ => return None,
        }
    }
    let head = String::from_utf8_lossy(&all).into_owned();
    let line = head.lines().next()?.strip_prefix("GET ")?.split(' ').next()?;
    Some(line.to_string())
}

fn say(mut s: TcpStream, status: &str, title: &str, words: &str) {
    let safe = |t: &str| t.replace('&', "&amp;").replace('<', "&lt;");
    let body = format!("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\"><title>{0}</title><style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#06060c;color:#c9cdf5;font:1rem/1.5 ui-monospace,monospace}}main{{padding:2rem;max-width:32rem}}h1{{font-size:1.5rem;color:#fff}}</style><main><h1>{0}</h1><p>{1}</p></main></html>", safe(title), safe(words));
    let _ = write!(s, "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'\r\n\r\n{body}", body.len());
}

/* ---------- the tokens kept on this computer: one per server and data folder, {token, person: {id, name}} ---------- */

fn key(dir: &Path, url: &str) -> String {
    format!("{url} {}", fs::canonicalize(dir).unwrap_or_else(|_| dir.into()).display())
}

fn all(keys: &Path) -> serde_json::Map<String, Value> {
    fs::read(keys.join(FILE)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn kept(keys: &Path, dir: &Path, url: &str) -> Option<Value> {
    all(keys).remove(&key(dir, url)).filter(|k| k["token"].is_string())
}

/// Keeps a token, or with `None` forgets it. → the one that was there
pub fn keep(keys: &Path, dir: &Path, url: &str, token: Option<Value>) -> Result<Option<Value>, String> {
    let _one = KEEPING.lock().unwrap_or_else(|p| p.into_inner());
    let mut book = all(keys);
    let was = match token {
        Some(t) => book.insert(key(dir, url), t),
        None => match book.remove(&key(dir, url)) {
            None => return Ok(None),
            was => was,
        },
    };
    fs::create_dir_all(keys).map_err(|e| e.to_string())?;
    let tmp = keys.join(format!("{FILE}.tmp"));
    let _ = fs::remove_file(&tmp);
    let mut o = fs::OpenOptions::new();
    o.create_new(true).write(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut o, 0o600);
    let mut f = o.open(&tmp).map_err(|e| e.to_string())?;
    f.write_all(json!(book).to_string().as_bytes()).and_then(|_| f.sync_all()).map_err(|e| e.to_string())?;
    drop(f);
    fs::rename(&tmp, keys.join(FILE)).map_err(|e| e.to_string())?;
    Ok(was)
}
