//! Hitsu: the self-hosted server for Hakobune. One program that keeps a library in a data folder (the same
//! library.json, covers and Backups as the desktop app, so a library moves either way) and serves it to browsers: the
//! Hakobune interface itself (hakobune/ui, built in) and a small HTTP API under /api/v1. The work is done by
//! hakobune-core, the same code the desktop app runs; both are a copy from the Hakobune repo (tools/sync-hakobune.sh).
//!
//! Settings come from the environment:
//!   HITSU_DATA   the data folder (default ./hitsu-data; /data in the container)
//!   HITSU_ADDR   where to listen (default 0.0.0.0:8550)
//!   HITSU_HOSTS  names it may be reached by besides IP addresses and localhost, comma-separated (hitsu.example.com)
//!
//! This version has one library and no sign-in: keep it on your home network, or behind a reverse proxy that asks
//! for a login. Accounts come later.

use hakobune_core::{self as core, gamesdb};
use include_dir::{include_dir, Dir};
use serde_json::json;
use std::{
    io::{Read, Write},
    net::IpAddr,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    thread,
};
use tiny_http::{Header, Method, Request, Response, Server};

/// Hitsu's own icon: the browser tab, and the home screen of a phone.
static ICON: &[u8] = include_bytes!("icon.png");
static UI: Dir<'static> = include_dir!("$CARGO_MANIFEST_DIR/hakobune/ui");
const VERSION: &str = env!("CARGO_PKG_VERSION");
/// The Hakobune version the interface and core in hakobune/ come from (tools/sync-hakobune.sh).
const HAKOBUNE: &str = include_str!("../hakobune/VERSION");
const WORKERS: usize = 8;
const MAX_LIBRARY: u64 = 64_000_000;
const MAX_FILE: u64 = 40_000_000;
const MAX_IMPORT: u64 = 250_000_000;

struct Hitsu {
    dir: PathBuf,
    hosts: Vec<String>,
    /// one save at a time
    saving: Mutex<()>,
    games: Arc<gamesdb::Progress>,
}

/// An answer: status, content type, body, and extra headers.
struct Answer {
    status: u16,
    kind: &'static str,
    body: Vec<u8>,
    headers: Vec<(&'static str, String)>,
}

impl Answer {
    fn new(status: u16, kind: &'static str, body: impl Into<Vec<u8>>) -> Self {
        Answer { status, kind, body: body.into(), headers: Vec::new() }
    }
    fn json(v: serde_json::Value) -> Self {
        Answer::new(200, "application/json", v.to_string())
    }
    fn text(status: u16, msg: impl Into<String>) -> Self {
        Answer::new(status, "text/plain; charset=utf-8", msg.into())
    }
    fn bytes(kind: &'static str, body: Vec<u8>) -> Self {
        Answer::new(200, kind, body)
    }
    fn none() -> Self {
        Answer::new(204, "text/plain", Vec::new())
    }
    fn with(mut self, name: &'static str, value: impl Into<String>) -> Self {
        self.headers.push((name, value.into()));
        self
    }
}

/// Errors from the core are plain sentences; a missing file is a 404, anything else the user's request couldn't do.
fn failed(e: String) -> Answer {
    let missing = e.contains("No such file") || e.contains("cannot find the file") || e.contains("not found");
    Answer::text(if missing { 404 } else { 400 }, e)
}

fn main() {
    let dir = PathBuf::from(std::env::var("HITSU_DATA").unwrap_or_else(|_| "hitsu-data".into()));
    let addr = std::env::var("HITSU_ADDR").unwrap_or_else(|_| "0.0.0.0:8550".into());
    let hosts = std::env::var("HITSU_HOSTS")
        .unwrap_or_default()
        .split(',')
        .map(|h| h.trim().to_ascii_lowercase())
        .filter(|h| !h.is_empty())
        .collect();
    if let Err(e) = std::fs::create_dir_all(dir.join("covers").join("small")) {
        eprintln!("Hitsu can't use the data folder {}: {e}", dir.display());
        std::process::exit(1);
    }
    let server = match Server::http(&addr) {
        Ok(s) => Arc::new(s),
        Err(e) => {
            eprintln!("Hitsu can't listen on {addr}: {e}");
            std::process::exit(1);
        }
    };
    let hitsu = Arc::new(Hitsu { dir, hosts, saving: Mutex::new(()), games: Arc::new(gamesdb::Progress::default()) });
    eprintln!("Hitsu {VERSION} (Hakobune {}) on http://{addr}, data in {}", HAKOBUNE.trim(), hitsu.dir.display());
    let workers: Vec<_> = (0..WORKERS)
        .map(|_| {
            let (server, hitsu) = (Arc::clone(&server), Arc::clone(&hitsu));
            thread::spawn(move || {
                for request in server.incoming_requests() {
                    serve(&hitsu, request);
                }
            })
        })
        .collect();
    for w in workers {
        let _ = w.join();
    }
}

fn serve(hitsu: &Hitsu, mut request: Request) {
    let answer = packed(answer(hitsu, &mut request), header(&request, "Accept-Encoding"), header(&request, "If-None-Match"));
    let mut resp = Response::from_data(answer.body).with_status_code(answer.status);
    let mut headers = vec![
        ("Content-Type", answer.kind.to_string()),
        ("X-Content-Type-Options", "nosniff".into()),
        ("Referrer-Policy", "no-referrer".into()),
        ("X-Frame-Options", "DENY".into()),
    ];
    headers.extend(answer.headers);
    for (name, value) in headers {
        if let Ok(h) = Header::from_bytes(name.as_bytes(), value.as_bytes()) {
            resp.add_header(h);
        }
    }
    let _ = request.respond(resp);
}

/// A browser that already has this very page file gets a bare "304, unchanged"; text goes out compressed (the interface is
/// about a third of its size then), pictures and fonts already are.
fn packed(mut a: Answer, accepts: Option<&str>, has: Option<&str>) -> Answer {
    let tag = a.headers.iter().find(|h| h.0 == "ETag").map(|h| h.1.clone());
    if let (Some(tag), Some(has)) = (tag, has) {
        if has.split(',').any(|t| t.trim().trim_start_matches("W/") == tag.trim_start_matches("W/")) {
            a.status = 304;
            a.body = Vec::new();
            return a;
        }
    }
    let text = a.kind.starts_with("text/") || a.kind == "application/json";
    let gzip = accepts.is_some_and(|s| s.split(',').any(|e| e.trim().eq_ignore_ascii_case("gzip")));
    if text && a.body.len() > 1024 {
        a = a.with("Vary", "Accept-Encoding");
        if gzip {
            let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
            if let Ok(small) = gz.write_all(&a.body).and_then(|_| gz.finish()) {
                a.body = small;
                a = a.with("Content-Encoding", "gzip");
            }
        }
    }
    a
}

fn header<'a>(request: &'a Request, name: &'static str) -> Option<&'a str> {
    request
        .headers()
        .iter()
        .find(|h| h.field.equiv(name))
        .map(|h| h.value.as_str())
}

/// Only names Hitsu was told about, IP addresses and localhost: a web page somewhere else that points a name of its
/// own at this server's address (DNS rebinding) is turned away, so it can't read the library through your browser.
fn host_allowed(hitsu: &Hitsu, host: Option<&str>) -> bool {
    let Some(host) = host else { return false };
    let host = host.trim().to_ascii_lowercase();
    let name = if let Some(rest) = host.strip_prefix('[') {
        rest.split(']').next().unwrap_or("").to_string()
    } else {
        host.rsplit_once(':').map_or(host.as_str(), |(n, port)| if port.chars().all(|c| c.is_ascii_digit()) { n } else { host.as_str() }).to_string()
    };
    name == "localhost" || name.parse::<IpAddr>().is_ok() || hitsu.hosts.contains(&name)
}

fn body(request: &mut Request, max: u64) -> Result<Vec<u8>, Answer> {
    if request.body_length().is_some_and(|n| n as u64 > max) {
        return Err(Answer::text(413, "too large"));
    }
    let mut bytes = Vec::new();
    request
        .as_reader()
        .take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| Answer::text(400, e.to_string()))?;
    if bytes.len() as u64 > max {
        return Err(Answer::text(413, "too large"));
    }
    Ok(bytes)
}

/// The query string's value for `key`, percent-decoded.
fn query(url: &str, key: &str) -> Option<String> {
    let q = url.split_once('?')?.1;
    q.split('&').find_map(|pair| {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        (decode(k) == key).then(|| decode(v))
    })
}

fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'+' => out.push(b' '),
            b'%' if i + 2 < b.len() => {
                match u8::from_str_radix(std::str::from_utf8(&b[i + 1..i + 3]).unwrap_or("zz"), 16) {
                    Ok(v) => {
                        out.push(v);
                        i += 2;
                    }
                    Err(_) => out.push(b'%'),
                }
            }
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn answer(hitsu: &Hitsu, request: &mut Request) -> Answer {
    if !host_allowed(hitsu, header(request, "Host")) {
        return Answer::text(421, "Hitsu doesn't answer to this name. Add it to HITSU_HOSTS.");
    }
    let url = request.url().to_string();
    let path = url.split('?').next().unwrap_or("").to_string();
    let method = request.method().clone();
    let Some(api) = path.strip_prefix("/api/v1/") else {
        return if method == Method::Get || method == Method::Head { page(&path) } else { Answer::text(405, "not here") };
    };
    // Changes need a header a plain form or another site's page can't send without asking first (CORS), and Hitsu never
    // says yes to another site.
    if method != Method::Get && method != Method::Head && header(request, "X-Hitsu") != Some("1") {
        return Answer::text(403, "missing the X-Hitsu header");
    }
    let dir = hitsu.dir.as_path();
    let method = if method == Method::Head { Method::Get } else { method };
    let parts: Vec<&str> = api.split('/').collect();
    match (&method, parts.as_slice()) {
        (Method::Get, ["info"]) => Answer::json(json!({ "app": "Hitsu", "version": VERSION, "hakobune": HAKOBUNE.trim(), "data": dir.display().to_string() })),
        (Method::Get, ["library"]) => match core::read_library(dir) {
            Ok(None) => Answer::none(),
            Ok(Some(l)) => Answer::json(json!({ "text": l.text, "note": l.note, "seen": format!("{:016x}", l.seen) })),
            Err(e) => Answer::text(500, e),
        },
        (Method::Get, ["library", "seen"]) => match core::library_seen(dir) {
            Ok(None) => Answer::none(),
            Ok(Some(seen)) => Answer::json(json!({ "seen": format!("{seen:016x}") })),
            Err(e) => Answer::text(500, e),
        },
        (Method::Put, ["library"]) => save_library(hitsu, request),
        (Method::Get, ["covers"]) => Answer::json(json!(core::covers(dir))),
        (Method::Get, ["covers", "small"]) => Answer::json(json!(core::small_covers(dir))),
        (Method::Get, ["covers", "small", name]) => file(core::small_path(dir, name), name),
        (Method::Put, ["covers", "small", name]) => match body(request, MAX_FILE) {
            Ok(b) => core::put_small(dir, name, &b).map_or_else(failed, |_| Answer::none()),
            Err(a) => a,
        },
        (Method::Get, ["covers", name]) => file(core::cover_path(dir, name), name),
        (Method::Put, ["covers", name]) => match body(request, MAX_FILE) {
            Ok(b) => core::put_cover(dir, name, &b).map_or_else(failed, |_| Answer::none()),
            Err(a) => a,
        },
        (Method::Delete, ["covers", name]) => core::del_cover(dir, name).map_or_else(failed, |_| Answer::none()),
        (Method::Get, ["search"]) => {
            let (site, q) = (query(&url, "site").unwrap_or_default(), query(&url, "q").unwrap_or_default());
            core::search_url(&site, &q).map_or_else(failed, |u| Answer::json(json!({ "url": u })))
        }
        (Method::Get, ["fetch", "image"]) => match core::fetch_image(&query(&url, "url").unwrap_or_default()) {
            Ok(b) => Answer::bytes("application/octet-stream", b),
            Err(e) => Answer::text(502, e),
        },
        (Method::Post, ["fetch", "text"]) => {
            let ask = match body(request, 1_000_000).map(|b| serde_json::from_slice::<serde_json::Value>(&b)) {
                Ok(Ok(v)) => v,
                Ok(Err(e)) => return Answer::text(400, e.to_string()),
                Err(a) => return a,
            };
            let s = |k: &str| ask.get(k).and_then(|v| v.as_str()).map(str::to_string);
            match core::fetch_text(&s("url").unwrap_or_default(), s("auth").as_deref(), s("body").as_deref()) {
                Ok(t) => Answer::new(200, "text/plain; charset=utf-8", t),
                Err(e) => Answer::text(502, e),
            }
        }
        (Method::Post, ["import"]) => match body(request, MAX_IMPORT) {
            Ok(b) => core::imports::open_import(&b).map_or_else(|e| Answer::text(400, e), |t| Answer::new(200, "application/json", t)),
            Err(a) => a,
        },
        (Method::Get, ["games", "status"]) => Answer::new(200, "application/json", gamesdb::status(dir, &hitsu.games).to_string()),
        (Method::Post, ["games", "fetch"]) => {
            let date = query(&url, "date").unwrap_or_default();
            if hitsu.games.start() {
                let (dir, games) = (dir.to_path_buf(), Arc::clone(&hitsu.games));
                thread::spawn(move || {
                    let result = gamesdb::refresh(&dir, &games, &date);
                    games.finish(result);
                });
            }
            Answer::none()
        }
        (Method::Get, ["games", "platform"]) => {
            gamesdb::platform(dir, &query(&url, "name").unwrap_or_default()).map_or_else(failed, |t| Answer::new(200, "application/json", t))
        }
        _ => Answer::text(404, "no such API"),
    }
}

/// Saves the library. The page sends the fingerprint of what it last read or wrote as X-Hitsu-Seen. When library.json
/// changed since (another device, the desktop app on the same folder), nothing is saved: the answer is 409 with the
/// library as it is now, for the page to combine with its own and send again (X-Hitsu-Merge: 1 says it can; a page from
/// before 0.2.0 gets a sentence to show). X-Hitsu-Keep: 1 keeps the version this save replaces in Backups, for when both
/// sides had changed the same thing; the answer names it.
fn save_library(hitsu: &Hitsu, request: &mut Request) -> Answer {
    let seen = header(request, "X-Hitsu-Seen").and_then(|s| u64::from_str_radix(s.trim(), 16).ok());
    let date = header(request, "X-Hitsu-Date").unwrap_or("").to_string();
    let merges = header(request, "X-Hitsu-Merge") == Some("1");
    let keep = header(request, "X-Hitsu-Keep") == Some("1");
    let bytes = match body(request, MAX_LIBRARY) {
        Ok(b) => b,
        Err(a) => return a,
    };
    let text = match String::from_utf8(bytes) {
        Ok(t) if serde_json::from_str::<serde_json::Value>(&t).is_ok_and(|v| v.is_object()) => t,
        _ => return Answer::text(400, "that isn't a library"),
    };
    let _one = hitsu.saving.lock().unwrap_or_else(|p| p.into_inner());
    match core::library_seen(&hitsu.dir) {
        Ok(now) if now.is_none() || now == seen => {}
        Ok(_) if !merges => return Answer::text(409, "The library was changed on another device since this page opened it. Reload the page, then make the change again."),
        Ok(_) => {
            return match core::read_library(&hitsu.dir) {
                Ok(Some(l)) => Answer { status: 409, ..Answer::json(json!({ "text": l.text, "note": l.note, "seen": format!("{:016x}", l.seen) })) },
                Ok(None) => Answer::text(500, "the library disappeared while it was being saved"),
                Err(e) => Answer::text(500, e),
            }
        }
        Err(e) => return Answer::text(500, e),
    }
    // not telling the core what was seen makes it keep the version it replaces
    let seen = if keep { None } else { seen };
    match core::write_library(&hitsu.dir, seen, &text, &date) {
        Ok(s) => Answer::json(json!({ "other": s.other, "seen": format!("{:016x}", s.seen) })),
        Err(e) => Answer::text(500, e),
    }
}

fn kind_of(name: &str) -> &'static str {
    match name.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "txt" => "text/plain; charset=utf-8",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        _ => "application/octet-stream",
    }
}

/// A cover or small copy. Their names change whenever the picture does, so browsers may keep them for good.
fn file(path: Result<PathBuf, String>, name: &str) -> Answer {
    match path.and_then(|p| std::fs::read(&p).map_err(|e| e.to_string())) {
        Ok(b) => {
            // a picture is shown as a picture only; an SVG can't run anything from here
            let kind = kind_of(name);
            Answer::bytes(if kind.starts_with("image/") { kind } else { "application/octet-stream" }, b)
                .with("Cache-Control", "private, max-age=31536000, immutable")
                .with("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
        }
        Err(e) => failed(e),
    }
}

/// The interface, built into the program. index.html is told it runs on Hitsu, and which Hakobune version it is.
fn page(path: &str) -> Answer {
    let rel = path.trim_start_matches('/');
    let rel = if rel.is_empty() { "index.html" } else { rel };
    if rel.split('/').any(|p| p.is_empty() || p == ".." || p.starts_with('.')) {
        return Answer::text(404, "not found");
    }
    // browsers also ask for /favicon.ico by themselves; they go by the type, not the name
    if rel == "icon.png" || rel == "favicon.ico" {
        return Answer::bytes("image/png", ICON.to_vec()).with("Cache-Control", "public, max-age=86400");
    }
    let Some(f) = UI.get_file(Path::new(rel)) else {
        return Answer::text(404, "not found");
    };
    let mut body = f.contents().to_vec();
    if rel == "index.html" {
        let html = String::from_utf8_lossy(&body).replacen("<head>", &format!("<head>\n<meta name=\"hitsu\" content=\"{VERSION}\">\n<meta name=\"hakobune\" content=\"{}\">\n<link rel=\"icon\" type=\"image/png\" href=\"icon.png\">\n<link rel=\"apple-touch-icon\" href=\"icon.png\">", HAKOBUNE.trim()), 1);
        body = html.into_bytes();
    }
    // no-cache: the browser asks every time, and is told "unchanged" by this tag (see packed)
    let tag = format!("W/\"{:016x}\"", core::fingerprint(&body));
    // the desktop app's rules (tauri.conf.json), with the API next to the page in place of the app's own channels
    Answer::bytes(kind_of(rel), body).with("Cache-Control", "no-cache").with("ETag", tag).with(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; \
         connect-src 'self' https://api.frankfurter.dev; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hitsu(hosts: &[&str]) -> Hitsu {
        Hitsu { dir: PathBuf::new(), hosts: hosts.iter().map(|h| h.to_string()).collect(), saving: Mutex::new(()), games: Default::default() }
    }

    #[test]
    fn only_known_names_are_answered() {
        let h = hitsu(&["hitsu.example.com"]);
        for ok in ["192.168.1.10:8550", "127.0.0.1", "localhost:8550", "[::1]:8550", "hitsu.example.com", "HITSU.example.com:443"] {
            assert!(host_allowed(&h, Some(ok)), "{ok}");
        }
        for bad in ["evil.example", "evil.example:8550", "192.168.1.10.evil.example", ""] {
            assert!(!host_allowed(&h, Some(bad)), "{bad}");
        }
        assert!(!host_allowed(&h, None));
    }

    #[test]
    fn query_values_are_decoded() {
        assert_eq!(query("/x?site=hltb&q=Final+Fantasy%20VII", "q").as_deref(), Some("Final Fantasy VII"));
        assert_eq!(query("/x?url=https%3A%2F%2Fa.b%2Fc", "url").as_deref(), Some("https://a.b/c"));
        assert_eq!(query("/x?a=1", "b"), None);
        assert_eq!(decode("100%"), "100%");
        assert_eq!(decode("%zz"), "%zz");
    }

    #[test]
    fn page_files_are_compressed_and_not_sent_twice() {
        let whole = page("/app.js").body;
        let a = packed(page("/app.js"), Some("br, gzip"), None);
        let mut back = Vec::new();
        flate2::read::GzDecoder::new(a.body.as_slice()).read_to_end(&mut back).unwrap();
        assert!(back == whole && a.body.len() * 2 < whole.len());
        assert!(packed(page("/app.js"), None, None).body == whole);
        let tag = a.headers.iter().find(|h| h.0 == "ETag").unwrap().1.clone();
        let again = packed(page("/app.js"), Some("gzip"), Some(&tag));
        assert_eq!((again.status, again.body.len()), (304, 0));
        assert_eq!(packed(page("/app.js"), None, Some("\"old\"")).status, 200);
    }

    #[test]
    fn the_page_is_served_and_told_it_runs_on_hitsu() {
        let a = page("/");
        assert_eq!(a.status, 200);
        assert!(String::from_utf8_lossy(&a.body).contains("<meta name=\"hitsu\""));
        assert_eq!(page("/app.js").kind, "text/javascript; charset=utf-8");
        for bad in ["/../Cargo.toml", "/.git/config", "/nope.js", "//etc/passwd"] {
            assert_eq!(page(bad).status, 404, "{bad}");
        }
    }
}
