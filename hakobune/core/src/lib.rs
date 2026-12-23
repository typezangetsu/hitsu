//! Hakobune's core, shared by the desktop app (src-tauri) and the Hitsu server (hitsu): reading and writing a data
//! folder (library.json, covers, backups), the online look-ups a web page can't make itself, the game list and
//! imports from other apps. Nothing here knows whether it runs in a window or behind a web server.

use std::{
    fs,
    io::{ErrorKind, Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

pub mod gamesdb;
pub mod hitsu;
mod signin;
pub mod imports;

pub const BACKUPS: &str = "Backups";
pub const USER_AGENT: &str = concat!("Hakobune/", env!("CARGO_PKG_VERSION"), " (personal catalogue app)");

/// A fingerprint of library.json's bytes (64-bit FNV-1a), to notice when something else changed the file. It's the
/// same in every build and on every machine, so Hitsu can hand it to a browser and compare it after a restart.
pub fn fingerprint(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325, |h, b| (h ^ u64::from(*b)).wrapping_mul(0x0100_0000_01b3))
}

/// What library.json held when this window last read or wrote it.
#[derive(Default)]
pub struct Seen(pub Mutex<Option<u64>>);

/// Every request goes through one of these: https only, also after a redirect, and a service that stops answering is
/// given up on instead of holding up every lookup after it.
pub fn web(whole: Option<u64>) -> ureq::Agent {
    let b = ureq::AgentBuilder::new()
        .https_only(true)
        .user_agent(USER_AGENT)
        .timeout_connect(Duration::from_secs(15))
        .timeout_read(Duration::from_secs(30));
    match whole {
        Some(secs) => b.timeout(Duration::from_secs(secs)).build(),
        None => b.build(),
    }
}

/* ---------- the data folder ---------- */

/// Covers and exports are named by the interface: a plain file name, nothing else, so no command can reach outside its
/// own folder.
pub fn plain_name(name: &str) -> Result<&str, String> {
    let ok = !name.is_empty()
        && name.len() <= 80
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    if ok {
        Ok(name)
    } else {
        Err(format!("not a file name: {name}"))
    }
}

pub fn cover_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    Ok(dir.join("covers").join(plain_name(name)?))
}

/// Small copies of the covers, for the views that show many at once. The page makes them; losing them costs nothing.
pub fn small_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    Ok(dir.join("covers").join("small").join(plain_name(name)?))
}

pub fn export_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let path = dir.join("Exports").join(plain_name(name)?);
    fs::create_dir_all(dir.join("Exports")).map_err(|e| e.to_string())?;
    Ok(path)
}

pub fn put_cover(dir: &Path, name: &str, bytes: &[u8]) -> Result<(), String> {
    // whole or not at all: another device may ask for it while it's being written
    let (path, tmp) = (cover_path(dir, name)?, dir.join("covers").join(format!(".{name}.tmp")));
    fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, path)).map_err(|e| e.to_string())
}

/// The names of the full-size covers and photos.
pub fn covers(dir: &Path) -> Vec<String> {
    let Ok(files) = fs::read_dir(dir.join("covers")) else {
        return Vec::new();
    };
    files.flatten().filter(|f| f.path().is_file()).filter_map(|f| f.file_name().into_string().ok()).filter(|n| plain_name(n).is_ok()).collect()
}

pub fn get_cover(dir: &Path, name: &str) -> Result<Vec<u8>, String> {
    fs::read(cover_path(dir, name)?).map_err(|e| e.to_string())
}

pub fn put_small(dir: &Path, name: &str, bytes: &[u8]) -> Result<(), String> {
    fs::create_dir_all(dir.join("covers").join("small")).map_err(|e| e.to_string())?;
    fs::write(small_path(dir, name)?, bytes).map_err(|e| e.to_string())
}

pub fn small_covers(dir: &Path) -> Vec<String> {
    let Ok(files) = fs::read_dir(dir.join("covers").join("small")) else {
        return Vec::new();
    };
    files.flatten().filter_map(|f| f.file_name().into_string().ok()).collect()
}

/// Removes a cover and its small copy; one that's already gone is fine.
pub fn del_cover(dir: &Path, name: &str) -> Result<(), String> {
    let _ = fs::remove_file(small_path(dir, name)?);
    match fs::remove_file(cover_path(dir, name)?) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// Exports go to an "Exports" folder inside the data folder; returns the full path.
pub fn write_export(dir: &Path, name: &str, bytes: &[u8]) -> Result<String, String> {
    let path = export_path(dir, name)?;
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// What reading the library found.
#[derive(Debug, PartialEq)]
pub struct Library {
    pub text: String,
    /// Empty, or why another version than library.json was opened.
    pub note: String,
    /// The fingerprint of library.json as it is on disk now: what a save compares against.
    pub seen: u64,
}

/// The library's text, and a note when it isn't simply library.json. An unreadable library.json is set aside in Backups
/// and the version before it is used; when that can't be read either it's an error, and the page then saves nothing.
pub fn read_library(dir: &Path) -> Result<Option<Library>, String> {
    let bytes = match fs::read(dir.join("library.json")) {
        Ok(b) => b,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };
    let seen = fingerprint(&bytes);
    let why = match library_text(bytes.clone()) {
        Ok(text) => return Ok(Some(Library { text, note: String::new(), seen })),
        Err(why) => why,
    };
    let before = fs::read(dir.join("library.json.bak"))
        .map_err(|e| e.to_string())
        .and_then(library_text)
        .map_err(|_| format!("library.json is damaged ({why}), and so is the version before it"))?;
    let aside = set_aside(dir, "library-damaged", &bytes)?;
    let note = format!("library.json was damaged, so the version saved before it was opened. The damaged file is kept as {aside}");
    Ok(Some(Library { text: before, note, seen }))
}

/// The fingerprint of library.json as it is now, without reading what's in it; None when there is no library yet.
pub fn library_seen(dir: &Path) -> Result<Option<u64>, String> {
    match fs::read(dir.join("library.json")) {
        Ok(b) => Ok(Some(fingerprint(&b))),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// read_library for one window, which remembers what it saw.
pub fn read_library_for(dir: &Path, seen: &Seen) -> Result<Option<(String, String)>, String> {
    let lib = read_library(dir)?;
    if let Some(l) = &lib {
        *seen.0.lock().unwrap() = Some(l.seen);
    }
    Ok(lib.map(|l| (l.text, l.note)))
}

fn library_text(bytes: Vec<u8>) -> Result<String, String> {
    let text = String::from_utf8(bytes).map_err(|e| e.to_string())?;
    match serde_json::from_str::<serde_json::Value>(&text) {
        Ok(v) if v.is_object() => Ok(text),
        Ok(_) => Err("it isn't a library".into()),
        Err(e) => Err(e.to_string()),
    }
}

/// Keeps a copy in Backups under a name of its own; returns that name. Only the newest ten of a kind stay.
pub fn set_aside(dir: &Path, kind: &str, bytes: &[u8]) -> Result<String, String> {
    let at = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis());
    back_up(dir, kind, &at.to_string(), bytes)
}

fn back_up(dir: &Path, kind: &str, when: &str, bytes: &[u8]) -> Result<String, String> {
    let folder = dir.join(BACKUPS);
    let name = format!("{kind}-{when}.json");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    fs::write(folder.join(&name), bytes).map_err(|e| e.to_string())?;
    let mut all: Vec<PathBuf> = fs::read_dir(&folder)
        .map_err(|e| e.to_string())?
        .flatten()
        .map(|f| f.path())
        .filter(|p| {
            let n = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            n.strip_prefix(kind)
                .and_then(|r| r.strip_prefix('-')?.strip_suffix(".json"))
                .is_some_and(|w| !w.is_empty() && w.chars().all(|c| c.is_ascii_digit() || c == '-'))
        })
        .collect();
    all.sort();
    for old in all.iter().take(all.len().saturating_sub(10)) {
        let _ = fs::remove_file(old);
    }
    Ok(format!("{BACKUPS}/{name}"))
}

/// What a save did.
#[derive(Debug, PartialEq)]
pub struct Saved {
    /// Empty, or the name of the version something else had saved meanwhile, kept in Backups.
    pub other: String,
    /// The fingerprint of what was just written.
    pub seen: u64,
}

/// Write a temporary file first and swap it in, keeping the previous version as library.json.bak, so a crash or a
/// full disk mid-write never leaves a half-written library. The first save of a day also keeps a copy in Backups. When
/// something else changed the file since `seen` (a second window, a synced folder, another browser), that version is
/// kept there too, and its name is returned so the page can say so. Callers save one at a time.
pub fn write_library(dir: &Path, seen: Option<u64>, text: &str, date: &str) -> Result<Saved, String> {
    let (lib, tmp) = (dir.join("library.json"), dir.join("library.json.tmp"));
    let mut file = fs::File::create(&tmp).map_err(|e| e.to_string())?;
    file.write_all(text.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    drop(file);
    let mut other = String::new();
    match fs::read(&lib) {
        Ok(now) => {
            if seen != Some(fingerprint(&now)) {
                other = set_aside(dir, "library-other", &now)?;
            }
            let day = date.len() == 10 && date.chars().all(|c| c.is_ascii_digit() || c == '-');
            if day && !dir.join(BACKUPS).join(format!("library-{date}.json")).exists() {
                back_up(dir, "library", date, &now)?;
            }
            fs::write(dir.join("library.json.bak"), &now).map_err(|e| e.to_string())?;
        }
        Err(e) if e.kind() == ErrorKind::NotFound => {}
        Err(e) => return Err(e.to_string()),
    }
    fs::rename(&tmp, &lib).map_err(|e| e.to_string())?;
    Ok(Saved { other, seen: fingerprint(text.as_bytes()) })
}

/// write_library for one window, which remembers what it saw; one save at a time.
pub fn write_library_for(dir: &Path, seen: &Seen, text: &str, date: &str) -> Result<String, String> {
    let mut seen = seen.0.lock().unwrap();
    let saved = write_library(dir, *seen, text, date)?;
    *seen = Some(saved.seen);
    Ok(saved.other)
}

/* ---------- look-ups ---------- */

/// "Search on…" buttons: a store's search for an item. The page names the site and the words; the address is built
/// here, so nothing but these searches can be opened.
pub fn search_url(site: &str, query: &str) -> Result<String, String> {
    let q: String = query
        .trim()
        .bytes()
        .take(200)
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            b' ' => "+".to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();
    if q.is_empty() {
        return Err("nothing to search for".into());
    }
    Ok(match site {
        "ebay-sold-com" => format!("https://www.ebay.com/sch/i.html?_nkw={q}&LH_Sold=1&LH_Complete=1"),
        "ebay-sold-de" => format!("https://www.ebay.de/sch/i.html?_nkw={q}&LH_Sold=1&LH_Complete=1"),
        "ebay-com" => format!("https://www.ebay.com/sch/i.html?_nkw={q}"),
        "ebay-de" => format!("https://www.ebay.de/sch/i.html?_nkw={q}"),
        "amazon-com" => format!("https://www.amazon.com/s?k={q}"),
        "amazon-de" => format!("https://www.amazon.de/s?k={q}"),
        "amazon-jp" => format!("https://www.amazon.co.jp/s?k={q}"),
        "pricecharting" => format!("https://www.pricecharting.com/search-products?q={q}&type=prices"),
        // an IMDb number (tt…) or a title
        "bluray" => format!("https://www.blu-ray.com/search/?quicksearch=1&quicksearch_keyword={q}&section=theatrical"),
        // a barcode, or artist and title
        "discogs" => format!("https://www.discogs.com/search/?type=all&q={q}"),
        "hltb" => format!("https://howlongtobeat.com/?q={q}"),
        // where the keys in Settings come from
        "key-tmdb" => "https://www.themoviedb.org/settings/api".into(),
        "key-omdb" => "https://www.omdbapi.com/apikey.aspx".into(),
        "key-tvdb" => "https://thetvdb.com/api-information".into(),
        _ => return Err(format!("unknown site: {site}")),
    })
}

/// The server an https address goes to, or "" for anything unusual. A name ends at / ? # or \\, and one with a user, a port
/// or any other character isn't a look-up's: "https://evil.example?x=.archive.org" goes to evil.example.
fn host_of(url: &str) -> &str {
    let host = url
        .strip_prefix("https://")
        .and_then(|rest| rest.split(['/', '?', '#', '\\']).next())
        .unwrap_or("");
    if host.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-')) {
        host
    } else {
        ""
    }
}

/// Cover pictures found by the online lookup are downloaded here rather than in the page, because those sites don't
/// all let a web page read their images. Only https, only the lookup's own hosts (redirects to their file servers are
/// followed), at most 15 MB.
pub fn fetch_image(url: &str) -> Result<Vec<u8>, String> {
    const HOSTS: [&str; 13] = [
        "image.tmdb.org",
        "artworks.thetvdb.com",
        "images.launchbox-app.com",
        "static.tvmaze.com",
        "covers.openlibrary.org",
        "commons.wikimedia.org",
        "upload.wikimedia.org",
        "thumb.wikimedia.org",
        "archive.org",
        "coverartarchive.org",
        "files1.comics.org",
        "s4.anilist.co",
        "dzcdn.net",
    ];
    let host = host_of(url);
    let allowed = HOSTS
        .iter()
        .any(|h| host == *h || host.ends_with(&format!(".{h}")));
    if !allowed {
        return Err(format!("not a lookup picture: {url}"));
    }
    let resp = web(Some(90)).get(url).call().map_err(|e| e.to_string())?;
    let mut bytes = Vec::new();
    resp.into_reader()
        .take(15_000_000)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    Ok(bytes)
}

/// Price and barcode look-ups that web pages can't make themselves (the services don't allow pages from other sites
/// to read their answers). Only https, only these hosts, at most 2 MB of text back. Keys the user entered in Settings
/// travel in the URL as each service expects, or as `auth`, a bearer token (TMDB's long key, TheTVDB). With `body` (JSON)
/// the request is a POST: TheTVDB's login, AniList's questions.
pub fn fetch_text(url: &str, auth: Option<&str>, body: Option<&str>) -> Result<String, String> {
    const HOSTS: [&str; 18] = [
        "api.themoviedb.org",
        "api4.thetvdb.com",
        "www.omdbapi.com",
        "en.wikipedia.org",
        "www.wikidata.org",
        "api.tvmaze.com",
        "openlibrary.org",
        "musicbrainz.org",
        "api.deezer.com",
        "www.comics.org",
        "graphql.anilist.co",
        "www.pricecharting.com",
        "api.upcitemdb.com",
        "api.upcdatabase.org",
        "go-upc.com",
        "api.barcodelookup.com",
        "www.googleapis.com",
        // the newest version number, see Updates in app.js
        "zangetsu.space",
    ];
    let host = host_of(url);
    if !HOSTS.contains(&host) {
        return Err(format!("not a lookup service: {host}"));
    }
    let web = web(Some(45));
    let mut req = if body.is_some() { web.post(url) } else { web.get(url) }.set("Accept", "application/json");
    if let Some(token) = auth {
        req = req.set("Authorization", &format!("Bearer {token}"));
    }
    let answer = match body {
        Some(json) => req.set("Content-Type", "application/json").send_string(json),
        None => req.call(),
    };
    let resp = match answer {
        Ok(r) => r,
        Err(ureq::Error::Status(code, r)) => {
            let body = r.into_string().unwrap_or_default();
            return Err(format!("{code}: {}", body.chars().take(300).collect::<String>()));
        }
        // the full message would show the address, and a key can be part of it
        Err(ureq::Error::Transport(t)) => return Err(format!("no connection ({})", t.kind())),
    };
    let mut text = String::new();
    resp.into_reader()
        .take(2_000_000)
        .read_to_string(&mut text)
        .map_err(|e| e.to_string())?;
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hk-core-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }
    fn backups(dir: &Path, kind: &str) -> usize {
        fs::read_dir(dir.join(BACKUPS)).map_or(0, |d| d.flatten().filter(|f| f.file_name().to_string_lossy().starts_with(kind)).count())
    }

    #[test]
    fn fingerprints_do_not_change_between_builds() {
        assert_eq!(fingerprint(b""), 0xcbf2_9ce4_8422_2325);
        assert_eq!(fingerprint(b"a"), 0xaf63_dc4c_8601_ec8c);
    }

    #[test]
    fn a_damaged_library_falls_back_and_is_kept() {
        let (dir, seen) = (folder("damaged"), Seen::default());
        assert_eq!(read_library_for(&dir, &seen).unwrap(), None);
        write_library_for(&dir, &seen, r#"{"games":[1]}"#, "2026-12-19").unwrap();
        write_library_for(&dir, &seen, r#"{"games":[1,2]}"#, "2026-12-19").unwrap();
        fs::write(dir.join("library.json"), r#"{"games":[1,"#).unwrap();
        let (text, note) = read_library_for(&dir, &seen).unwrap().unwrap();
        assert_eq!(text, r#"{"games":[1]}"#);
        assert!(note.contains("Backups/library-damaged-"));
        assert_eq!(backups(&dir, "library-damaged-"), 1);
        fs::write(dir.join("library.json.bak"), "").unwrap();
        assert!(read_library_for(&dir, &seen).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn another_windows_changes_are_kept_and_days_are_backed_up() {
        let (dir, a, b) = (folder("two"), Seen::default(), Seen::default());
        write_library_for(&dir, &a, r#"{"v":1}"#, "2026-12-01").unwrap();
        read_library_for(&dir, &b).unwrap();
        assert_eq!(write_library_for(&dir, &a, r#"{"v":2}"#, "2026-12-01").unwrap(), "");
        let kept = write_library_for(&dir, &b, r#"{"v":3}"#, "2026-12-01").unwrap();
        assert_eq!(fs::read_to_string(dir.join(&kept)).unwrap(), r#"{"v":2}"#);
        for day in 2..20 {
            write_library_for(&dir, &b, r#"{"v":4}"#, &format!("2026-12-{day:02}")).unwrap();
        }
        assert_eq!(backups(&dir, "library-2026"), 10);
        assert_eq!(backups(&dir, "library-other-"), 1);
        assert!(dir.join("Backups/library-2026-12-19.json").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_save_from_what_is_on_disk_keeps_no_other_version() {
        let dir = folder("seen");
        let first = write_library(&dir, None, r#"{"v":1}"#, "").unwrap();
        assert_eq!(read_library(&dir).unwrap().unwrap().seen, first.seen);
        assert_eq!(library_seen(&dir).unwrap(), Some(first.seen));
        assert_eq!(write_library(&dir, Some(first.seen), r#"{"v":2}"#, "").unwrap().other, "");
        assert_ne!(write_library(&dir, Some(first.seen), r#"{"v":3}"#, "").unwrap().other, "");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn names_cannot_leave_their_folder() {
        let dir = folder("names");
        for bad in ["", "..", "../x", "a/b", "a\\b", ".hidden", "C:x"] {
            assert!(cover_path(&dir, bad).is_err() && small_path(&dir, bad).is_err() && export_path(&dir, bad).is_err(), "{bad}");
        }
        assert!(cover_path(&dir, "abc-1.webp").is_ok());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn searches_and_lookups_stay_on_their_sites() {
        assert_eq!(search_url("hltb", "Final Fantasy VII").unwrap(), "https://howlongtobeat.com/?q=Final+Fantasy+VII");
        assert!(search_url("evil", "x").is_err() && search_url("hltb", "  ").is_err());
        assert!(fetch_image("https://evil.example/x.jpg").is_err());
        assert!(fetch_image("http://image.tmdb.org/x.jpg").is_err());
        assert!(fetch_text("https://evil.example/", None, None).is_err());
        assert_eq!(host_of("https://ia800.us.archive.org/1/x.jpg?a=b"), "ia800.us.archive.org");
        for bad in [
            "https://evil.example?x=.archive.org/", "https://evil.example#.archive.org/", "https://evil.example\\.archive.org/",
            "https://image.tmdb.org@evil.example/", "https://a@evil.example?.archive.org/", "https://evil.example:1\t.archive.org/",
        ] {
            assert!(fetch_image(bad).unwrap_err().starts_with("not a lookup"), "{bad}");
            assert!(fetch_text(bad, None, None).unwrap_err().starts_with("not a lookup"), "{bad}");
        }
    }
}
