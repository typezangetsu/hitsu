//! The desktop app's side of a connection to Hitsu, the self-hosted server. The page decides what to combine and when
//! (ui/app.js, Sync; ui/merge.js); this asks the server, moves covers, and remembers in the data folder:
//!   hitsu.json       the address, the fingerprint of the library both last agreed on, and covers still to remove there
//!   hitsu-base.json  that library, which later changes on either side are compared with
//! Without a hitsu.json nothing here is used.

use crate::{cover_path, get_cover, plain_name, put_cover, set_aside, USER_AGENT};
use serde_json::{json, Value};
use std::{fs, io::Read, path::Path, time::Duration};

const STATE: &str = "hitsu.json";
const BASE: &str = "hitsu-base.json";
const MAX_LIBRARY: u64 = 64_000_000;
const MAX_FILE: u64 = 40_000_000;
/// How an error starts when the server simply isn't there, as opposed to answering with a problem.
pub const AWAY: &str = "Hitsu can't be reached";
const SIGN_IN: &str = "That address asks for a sign-in first, which Hakobune can't do yet. Use Hitsu's own address on your network, such as http://192.168.1.10:8550";

/// "192.168.1.10:8550" or a pasted page address → scheme and host only.
pub fn address(typed: &str) -> Result<String, String> {
    let typed = typed.trim();
    let (scheme, rest) = typed.split_once("://").unwrap_or(("http", typed));
    let scheme = scheme.to_ascii_lowercase();
    let host = rest.split(['/', '?', '#', '\\']).next().unwrap_or("").to_ascii_lowercase();
    let fine = |c: char| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ':' | '[' | ']');
    if !matches!(scheme.as_str(), "http" | "https") || host.is_empty() || !host.chars().all(fine) {
        return Err("That isn't an address. It looks like http://192.168.1.10:8550".into());
    }
    Ok(format!("{scheme}://{host}"))
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .user_agent(USER_AGENT)
        .redirects(0) // only the address that was typed in
        .timeout_connect(Duration::from_secs(6))
        .timeout_read(Duration::from_secs(30))
        .timeout_write(Duration::from_secs(30))
        .build()
}

struct Reply {
    status: u16,
    body: Vec<u8>,
}

fn ask(url: &str, method: &str, path: &str, headers: &[(&str, &str)], body: Option<&[u8]>, max: u64) -> Result<Reply, String> {
    let mut r = agent().request(method, &format!("{url}/api/v1/{path}")).set("X-Hitsu", "1");
    for (k, v) in headers {
        r = r.set(k, v);
    }
    let answer = match body {
        Some(b) => r.send_bytes(b),
        None => r.call(),
    };
    let answer = match answer {
        Ok(a) | Err(ureq::Error::Status(_, a)) => a,
        Err(ureq::Error::Transport(t)) => return Err(format!("{AWAY} at {url}: {}", t.message().unwrap_or("no answer"))),
    };
    let (status, page) = (answer.status(), answer.content_type() == "text/html");
    if (300..400).contains(&status) || matches!(status, 401 | 403) && page {
        return Err(SIGN_IN.into());
    }
    let mut bytes = Vec::new();
    answer
        .into_reader()
        .take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("{AWAY} at {url}: {e}"))?;
    if bytes.len() as u64 > max {
        return Err("Hitsu sent more than Hakobune can take".into());
    }
    if matches!(status, 502..=504) {
        return Err(format!("{AWAY} at {url}: it answers {status}"));
    }
    Ok(Reply { status, body: bytes })
}

impl Reply {
    /// The answer when all went well; what Hitsu said when it didn't.
    fn good(self) -> Result<Option<Vec<u8>>, String> {
        match self.status {
            200 => Ok(Some(self.body)),
            204 => Ok(None),
            s => {
                let said: String = String::from_utf8_lossy(&self.body).trim().chars().take(300).collect();
                Err(if said.is_empty() || said.starts_with('<') { format!("Hitsu answered {s}") } else { said })
            }
        }
    }
    fn json(self) -> Result<Value, String> {
        match self.good()? {
            Some(b) => serde_json::from_slice(&b).map_err(|_| "That address answers, but it isn't Hitsu".to_string()),
            None => Ok(Value::Null),
        }
    }
}

/// Is this Hitsu, and can it combine changes? Without a port, Hitsu's usual one is tried as well.
fn check(typed: &str) -> Result<Value, String> {
    let url = address(typed)?;
    let port = url.rsplit(']').next().unwrap_or("").matches(':').count() > usize::from(!url.contains(']'));
    let look = |url: &str| -> Result<Value, String> {
        let info = ask(url, "GET", "info", &[], None, 100_000)?.json()?;
        if info["app"] != "Hitsu" {
            return Err("That address answers, but it isn't Hitsu".into());
        }
        let version = info["version"].as_str().unwrap_or("?");
        if ask(url, "GET", "library/seen", &[], None, 100_000)?.status == 404 {
            return Err(format!("This is Hitsu {version}. Connecting needs Hitsu 0.2.0 or newer, so update the server first."));
        }
        Ok(json!({ "url": url, "version": version, "hakobune": info["hakobune"] }))
    };
    match look(&url) {
        Err(e) if !port && url.starts_with("http://") => look(&format!("{url}:8550")).map_err(|_| e),
        r => r,
    }
}

fn state(dir: &Path) -> Value {
    fs::read(dir.join(STATE))
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .filter(|v| v["url"].is_string())
        .unwrap_or(Value::Null)
}

fn write(dir: &Path, name: &str, text: &str) -> Result<(), String> {
    use std::io::Write;
    let tmp = dir.join(format!("{name}.tmp"));
    let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
    f.write_all(text.as_bytes()).and_then(|_| f.sync_all()).map_err(|e| e.to_string())?;
    drop(f);
    fs::rename(&tmp, dir.join(name)).map_err(|e| e.to_string())
}

fn forget(dir: &Path, name: &str) -> Result<(), String> {
    match fs::remove_file(dir.join(name)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

fn change(dir: &Path, key: &str, value: Value) -> Result<(), String> {
    let mut s = state(dir);
    if s.is_null() {
        return Err("not connected to Hitsu".into());
    }
    s[key] = value;
    write(dir, STATE, &s.to_string())
}

/// Everything the page can ask for, by name.
pub fn call(dir: &Path, what: &str, with: &Value) -> Result<Value, String> {
    let text = |k: &str| with[k].as_str().ok_or_else(|| format!("missing {k}"));
    let url = || state(dir)["url"].as_str().map(str::to_string).ok_or_else(|| "not connected to Hitsu".to_string());
    match what {
        "state" => Ok(state(dir)),
        "check" => check(text("url")?),
        "connect" => {
            forget(dir, BASE)?;
            write(dir, STATE, &json!({ "url": address(text("url")?)?, "seen": "", "gone": [] }).to_string())?;
            Ok(Value::Null)
        }
        "disconnect" => forget(dir, STATE).and_then(|_| forget(dir, BASE)).map(|_| Value::Null),
        "base" => match fs::read_to_string(dir.join(BASE)) {
            Ok(t) => Ok(json!(t)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Value::Null),
            Err(e) => Err(e.to_string()),
        },
        // base first: with an old fingerprint next to it, the library is only looked at once more
        "settle" => {
            write(dir, BASE, text("text")?)?;
            change(dir, "seen", json!(text("seen")?)).map(|_| Value::Null)
        }
        "gone" => change(dir, "gone", with["names"].clone()).map(|_| Value::Null),
        "keep" => set_aside(dir, if with["theirs"] == true { "library-hitsu" } else { "library-before-hitsu" }, text("text")?.as_bytes()).map(|n| json!(n)),
        "mine" => Ok(json!(crate::covers(dir))),
        "seen" => ask(&url()?, "GET", "library/seen", &[], None, 100_000)?.json().map(|v| v["seen"].clone()),
        // given an address, the library there before connecting to it
        "library" => {
            let at = match with["url"].as_str() {
                Some(u) => address(u)?,
                None => url()?,
            };
            ask(&at, "GET", "library", &[], None, MAX_LIBRARY * 2)?.json()
        }
        "save" => {
            let mut headers = vec![("Content-Type", "application/json"), ("X-Hitsu-Merge", "1"), ("X-Hitsu-Seen", text("seen")?), ("X-Hitsu-Date", text("date")?)];
            if with["keep"] == true {
                headers.push(("X-Hitsu-Keep", "1"));
            }
            let r = ask(&url()?, "PUT", "library", &headers, Some(text("text")?.as_bytes()), MAX_LIBRARY * 2)?;
            if r.status == 409 { Ok(json!({ "stale": true })) } else { r.json() }
        }
        "covers" => ask(&url()?, "GET", "covers", &[], None, MAX_LIBRARY)?.json(),
        // → whether there was a file to send or fetch
        "send_cover" => {
            let name = plain_name(text("name")?)?;
            if !cover_path(dir, name)?.is_file() {
                return Ok(json!(false));
            }
            ask(&url()?, "PUT", &format!("covers/{name}"), &[], Some(&get_cover(dir, name)?), 100_000)?.good().map(|_| json!(true))
        }
        "fetch_cover" => {
            let name = plain_name(text("name")?)?;
            if cover_path(dir, name)?.is_file() {
                return Ok(json!(true));
            }
            let r = ask(&url()?, "GET", &format!("covers/{name}"), &[], None, MAX_FILE)?;
            if r.status == 404 {
                return Ok(json!(false));
            }
            match r.good()? {
                Some(b) => put_cover(dir, name, &b).map(|_| json!(true)),
                None => Ok(json!(false)),
            }
        }
        "drop_cover" => {
            let r = ask(&url()?, "DELETE", &format!("covers/{}", plain_name(text("name")?)?), &[], None, 100_000)?;
            if r.status == 404 { Ok(Value::Null) } else { r.good().map(|_| Value::Null) }
        }
        _ => Err(format!("no such thing: {what}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn addresses_are_a_scheme_and_a_host() {
        for (typed, url) in [
            ("192.168.1.10:8550", "http://192.168.1.10:8550"),
            (" http://Hitsu.lan:8550/index.html?x#y ", "http://hitsu.lan:8550"),
            ("https://hitsu.example.com", "https://hitsu.example.com"),
            ("[fd00::1]:8550", "http://[fd00::1]:8550"),
        ] {
            assert_eq!(address(typed).unwrap(), url);
        }
        for bad in ["", "ftp://x", "http://", "me@host", "a b", "file:///etc/passwd", "http://a@b/"] {
            assert!(address(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn the_connection_is_remembered_and_forgotten() {
        let dir = std::env::temp_dir().join(format!("hako-link-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let ask = |what: &str, with: Value| call(&dir, what, &with);
        assert_eq!(ask("state", json!({})).unwrap(), Value::Null);
        assert!(ask("settle", json!({ "text": "{}", "seen": "1" })).is_err() && ask("seen", json!({})).is_err());
        ask("connect", json!({ "url": "127.0.0.1:9" })).unwrap();
        ask("settle", json!({ "text": "{\"games\":[]}", "seen": "ab" })).unwrap();
        ask("gone", json!({ "names": ["a.jpg"] })).unwrap();
        assert_eq!(ask("state", json!({})).unwrap(), json!({ "url": "http://127.0.0.1:9", "seen": "ab", "gone": ["a.jpg"] }));
        assert_eq!(ask("base", json!({})).unwrap(), json!("{\"games\":[]}"));
        assert!(ask("seen", json!({})).unwrap_err().starts_with(AWAY));
        assert!(ask("send_cover", json!({ "name": "../x" })).is_err() && ask("fetch_cover", json!({ "name": "../x" })).is_err());
        ask("disconnect", json!({})).unwrap();
        assert_eq!((ask("state", json!({})).unwrap(), ask("base", json!({})).unwrap()), (Value::Null, Value::Null));
        let _ = fs::remove_dir_all(&dir);
    }
}
