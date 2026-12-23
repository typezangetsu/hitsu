//! The desktop app's side of a connection to Hitsu, the self-hosted server. The page decides what to combine and when
//! (ui/app.js, Sync; ui/merge.js); this asks the server, moves covers, and remembers in the data folder:
//!   hitsu.json       the address, the fingerprint of the library both last agreed on, and covers still to remove there
//!   hitsu-base.json  that library, which later changes on either side are compared with
//! Without a hitsu.json nothing here is used. The token it signs in with is kept apart from these (signin.rs).

use crate::{cover_path, get_cover, plain_name, put_cover, set_aside, signin, USER_AGENT};
use serde_json::{json, Value};
use std::{fs, io::Read, path::Path, time::Duration};

const STATE: &str = "hitsu.json";
const BASE: &str = "hitsu-base.json";
const MAX_LIBRARY: u64 = 64_000_000;
const MAX_FILE: u64 = 40_000_000;
/// How an error starts when the server simply isn't there, as opposed to answering with a problem.
pub const AWAY: &str = "Hitsu can't be reached";
const SIGN_IN: &str = "Something in front of Hitsu asks for a sign-in of its own, which Hakobune can't pass. Use Hitsu's own address on your network, such as http://192.168.1.10:8550";
/// How an error starts when signing in again is what helps.
pub const OUT: &str = "Signed out of Hitsu";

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

/// Where requests go, and as whom.
struct Way {
    url: String,
    token: Option<String>,
    person: String,
}

impl Way {
    /// An address before it's connected to, with the token for it if there is one.
    fn to(dir: &Path, keys: &Path, url: String) -> Way {
        let kept = signin::kept(keys, dir, &url).unwrap_or(Value::Null);
        Way { url, token: kept["token"].as_str().map(str::to_string), person: kept["person"]["id"].as_str().unwrap_or("").to_string() }
    }
    /// The server this folder is connected to. Its library is one person's: with somebody else's token, or before that
    /// is settled (see claim), nothing is asked, or one person's titles would be taken for changes to the other's.
    fn connected(dir: &Path, keys: &Path) -> Result<Way, String> {
        let s = state(dir);
        let way = Way::to(dir, keys, s["url"].as_str().ok_or("not connected to Hitsu")?.to_string());
        if s["person"]["id"].as_str().unwrap_or("") != way.person { Err(OUT.into()) } else { Ok(way) }
    }
}

fn ask(way: &Way, method: &str, path: &str, headers: &[(&str, &str)], body: Option<&[u8]>, max: u64) -> Result<Reply, String> {
    let url = &way.url;
    let mut r = agent().request(method, &format!("{url}/api/v1/{path}")).set("X-Hitsu", "1");
    if let Some(t) = &way.token {
        r = r.set("Authorization", &format!("Bearer {t}"));
        if !way.person.is_empty() {
            r = r.set("X-Hitsu-Person", &way.person);
        }
    }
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
    if status == 401 {
        return Err(OUT.into());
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
        let way = Way { url: url.into(), token: None, person: String::new() };
        let info = ask(&way, "GET", "info", &[], None, 100_000)?.json()?;
        if info["app"] != "Hitsu" {
            return Err("That address answers, but it isn't Hitsu".into());
        }
        let version = info["version"].as_str().unwrap_or("?");
        let logins = info["logins"] == true;
        if !logins && ask(&way, "GET", "library/seen", &[], None, 100_000)?.status == 404 {
            return Err(format!("This is Hitsu {version}. Connecting needs Hitsu 0.2.0 or newer, so update the server first."));
        }
        Ok(json!({ "url": url, "version": version, "hakobune": info["hakobune"], "logins": logins }))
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

/// Turns the browser's code into a token and keeps it.
fn signed_in(dir: &Path, keys: &Path, url: &str, code: &str, secret: &str) -> Result<Value, String> {
    let open = Way { url: url.into(), token: None, person: String::new() };
    let body = json!({ "code": code, "verifier": secret }).to_string();
    let got = ask(&open, "POST", "session/app", &[("Content-Type", "application/json")], Some(body.as_bytes()), 100_000)?.json()?;
    let (Some(token), Some(id), Some(name)) = (got["token"].as_str(), got["person"]["id"].as_str(), got["person"]["name"].as_str()) else {
        return Err("That address answers, but it isn't Hitsu".into());
    };
    let (new, s) = (Way { url: url.into(), token: Some(token.into()), person: id.into() }, state(dir));
    let whose = &s["person"];
    if s["url"] == url && whose["id"].is_string() && whose["id"] != id {
        let _ = ask(&new, "DELETE", "session", &[], None, 100_000);
        return Err(format!("That is {name}'s account, and this computer is connected as {}. Disconnect first to change accounts.", whose["name"].as_str().unwrap_or("somebody else")));
    }
    if let Some(old) = signin::keep(keys, dir, url, Some(json!({ "token": token, "person": { "id": id, "name": name } })))? {
        let _ = ask(&Way { token: old["token"].as_str().map(str::to_string), person: String::new(), url: url.into() }, "DELETE", "session", &[], None, 100_000);
    }
    Ok(json!({ "id": id, "name": name }))
}

/// Forgets the token here at once, and on the server when it can be reached.
fn sign_out(dir: &Path, keys: &Path, url: &str) -> Result<(), String> {
    let way = Way::to(dir, keys, url.into());
    signin::keep(keys, dir, url, None)?;
    if way.token.is_some() {
        std::thread::spawn(move || ask(&way, "DELETE", "session", &[], None, 100_000));
    }
    Ok(())
}

/// Everything the page can ask for, by name. `keys` is a folder for this computer's user only, outside the data folder.
pub fn call(dir: &Path, keys: &Path, what: &str, with: &Value) -> Result<Value, String> {
    let text = |k: &str| with[k].as_str().ok_or_else(|| format!("missing {k}"));
    let way = || Way::connected(dir, keys);
    match what {
        "state" => Ok(state(dir)),
        "check" => check(text("url")?),
        "connect" => {
            forget(dir, BASE)?;
            let url = address(text("url")?)?;
            let person = signin::kept(keys, dir, &url).map_or(Value::Null, |k| k["person"].clone());
            write(dir, STATE, &json!({ "url": url, "person": person, "seen": "", "gone": [] }).to_string())?;
            Ok(Value::Null)
        }
        // → {open: the page for the browser}; "signed" then says who it is, or null while the browser is busy
        "signin" => {
            let url = address(text("url")?)?;
            let (dir, keys, at) = (dir.to_path_buf(), keys.to_path_buf(), url.clone());
            signin::begin(&url, move |code, secret| signed_in(&dir, &keys, &at, code, secret)).map(|page| json!({ "open": page }))
        }
        "signed" => signin::ended(),
        "signin_stop" => {
            signin::stop();
            Ok(Value::Null)
        }
        // signed in, but not connected after all
        "signout" => sign_out(dir, keys, &address(text("url")?)?).map(|_| Value::Null),
        // connected before Hitsu had accounts: from now on it's this person's library. What both sides last agreed on may
        // have been another one, so it's forgotten and the two are combined afresh: nothing is taken for deleted.
        "claim" => {
            let s = state(dir);
            let kept = signin::kept(keys, dir, s["url"].as_str().unwrap_or("")).ok_or(OUT)?;
            forget(dir, BASE)?;
            change(dir, "seen", json!(""))?;
            change(dir, "person", kept["person"].clone()).map(|_| Value::Null)
        }
        "disconnect" => {
            if let Some(url) = state(dir)["url"].as_str() {
                sign_out(dir, keys, url)?;
            }
            forget(dir, STATE).and_then(|_| forget(dir, BASE)).map(|_| Value::Null)
        }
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
        "seen" => ask(&way()?, "GET", "library/seen", &[], None, 100_000)?.json().map(|v| v["seen"].clone()),
        // given an address, the library there before connecting to it
        "library" => {
            let at = match with["url"].as_str() {
                Some(u) => Way::to(dir, keys, address(u)?),
                None => way()?,
            };
            ask(&at, "GET", "library", &[], None, MAX_LIBRARY * 2)?.json()
        }
        "save" => {
            let mut headers = vec![("Content-Type", "application/json"), ("X-Hitsu-Merge", "1"), ("X-Hitsu-Seen", text("seen")?), ("X-Hitsu-Date", text("date")?)];
            if with["keep"] == true {
                headers.push(("X-Hitsu-Keep", "1"));
            }
            let r = ask(&way()?, "PUT", "library", &headers, Some(text("text")?.as_bytes()), MAX_LIBRARY * 2)?;
            if r.status == 409 { Ok(json!({ "stale": true })) } else { r.json() }
        }
        "covers" => ask(&way()?, "GET", "covers", &[], None, MAX_LIBRARY)?.json(),
        // → whether there was a file to send or fetch
        "send_cover" => {
            let name = plain_name(text("name")?)?;
            if !cover_path(dir, name)?.is_file() {
                return Ok(json!(false));
            }
            ask(&way()?, "PUT", &format!("covers/{name}"), &[], Some(&get_cover(dir, name)?), 100_000)?.good().map(|_| json!(true))
        }
        "fetch_cover" => {
            let name = plain_name(text("name")?)?;
            if cover_path(dir, name)?.is_file() {
                return Ok(json!(true));
            }
            let r = ask(&way()?, "GET", &format!("covers/{name}"), &[], None, MAX_FILE)?;
            if r.status == 404 {
                return Ok(json!(false));
            }
            match r.good()? {
                Some(b) => put_cover(dir, name, &b).map(|_| json!(true)),
                None => Ok(json!(false)),
            }
        }
        "drop_cover" => {
            let r = ask(&way()?, "DELETE", &format!("covers/{}", plain_name(text("name")?)?), &[], None, 100_000)?;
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
        let ask = |what: &str, with: Value| call(&dir, &dir.join("keys"), what, &with);
        assert_eq!(ask("state", json!({})).unwrap(), Value::Null);
        assert!(ask("settle", json!({ "text": "{}", "seen": "1" })).is_err() && ask("seen", json!({})).is_err());
        ask("connect", json!({ "url": "127.0.0.1:9" })).unwrap();
        ask("settle", json!({ "text": "{\"games\":[]}", "seen": "ab" })).unwrap();
        ask("gone", json!({ "names": ["a.jpg"] })).unwrap();
        assert_eq!(ask("state", json!({})).unwrap(), json!({ "url": "http://127.0.0.1:9", "person": null, "seen": "ab", "gone": ["a.jpg"] }));
        assert_eq!(ask("base", json!({})).unwrap(), json!("{\"games\":[]}"));
        assert!(ask("seen", json!({})).unwrap_err().starts_with(AWAY));
        assert!(ask("send_cover", json!({ "name": "../x" })).is_err() && ask("fetch_cover", json!({ "name": "../x" })).is_err());
        // a token of somebody the folder isn't connected as is never used
        let ann = json!({ "token": "hitsu_x", "person": { "id": "1", "name": "Ann" } });
        signin::keep(&dir.join("keys"), &dir, "http://127.0.0.1:9", Some(ann)).unwrap();
        assert_eq!(ask("seen", json!({})).unwrap_err(), OUT);
        ask("claim", json!({})).unwrap();
        assert!(ask("seen", json!({})).unwrap_err().starts_with(AWAY));
        let s = ask("state", json!({})).unwrap();
        assert_eq!((&s["person"]["name"], &s["seen"], ask("base", json!({})).unwrap()), (&json!("Ann"), &json!(""), Value::Null));
        assert!(!s.to_string().contains("hitsu_x"), "the token stays out of the data folder");
        #[cfg(unix)]
        assert_eq!(std::os::unix::fs::PermissionsExt::mode(&fs::metadata(dir.join("keys/hitsu-token.json")).unwrap().permissions()) & 0o777, 0o600);
        ask("disconnect", json!({})).unwrap();
        assert!(!fs::read_to_string(dir.join("keys/hitsu-token.json")).unwrap().contains("hitsu_x"));
        assert_eq!((ask("state", json!({})).unwrap(), ask("base", json!({})).unwrap()), (Value::Null, Value::Null));
        let _ = fs::remove_dir_all(&dir);
    }
}
