//! The game list: names, years, developers, genres and front-of-box pictures per platform and region, from the
//! LaunchBox Games Database, which publishes all of it as one zip every day. The zip (about 110 MB, 530 MB of XML) is
//! downloaded once when the user asks for it, boiled down to one small JSON file per platform in the data folder's
//! "Game list", and deleted. Looking a game up then needs no service, no key and no waiting; only the chosen
//! pictures are downloaded (fetch_image).

use quick_xml::{escape::resolve_xml_entity, events::Event, Reader};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    io::{BufRead, BufReader, Read, Write},
    path::Path,
    sync::atomic::{AtomicBool, AtomicU64, Ordering},
    sync::Mutex,
};

const SOURCE: &str = "https://gamesdb.launchbox-app.com/Metadata.zip";
pub const FOLDER: &str = "Game list";

/// LaunchBox's platform name, and the file its games go to (the interface knows the same file names).
const PLATFORMS: [(&str, &str); 29] = [
    ("Sony Playstation 5", "ps5"),
    ("Sony Playstation 4", "ps4"),
    ("Sony Playstation 3", "ps3"),
    ("Sony Playstation 2", "ps2"),
    ("Sony Playstation", "ps1"),
    ("Sony PSP", "psp"),
    ("Sony Playstation Vita", "vita"),
    ("Nintendo Switch 2", "switch2"),
    ("Nintendo Switch", "switch"),
    ("Nintendo Wii U", "wiiu"),
    ("Nintendo Wii", "wii"),
    ("Nintendo GameCube", "gamecube"),
    ("Nintendo 64", "n64"),
    ("Super Nintendo Entertainment System", "snes"),
    ("Nintendo Entertainment System", "nes"),
    ("Nintendo 3DS", "3ds"),
    ("Nintendo DS", "ds"),
    ("Nintendo Game Boy Advance", "gba"),
    ("Nintendo Game Boy Color", "gbc"),
    ("Nintendo Game Boy", "gb"),
    ("Microsoft Xbox Series X/S", "xboxseries"),
    ("Microsoft Xbox One", "xboxone"),
    ("Microsoft Xbox 360", "xbox360"),
    ("Microsoft Xbox", "xbox"),
    ("Windows", "pc"),
    ("Sega Genesis", "megadrive"),
    ("Sega Dreamcast", "dreamcast"),
    ("Sega Saturn", "saturn"),
    ("Sega Master System", "mastersystem"),
];

/// What the download is doing, for the progress line in the interface.
#[derive(Default)]
pub struct Progress {
    running: AtomicBool,
    unpacking: AtomicBool,
    done: AtomicU64,
    total: AtomicU64,
    error: Mutex<String>,
}

impl Progress {
    /// Claims the work; false when it's already running.
    pub fn start(&self) -> bool {
        if self.running.swap(true, Ordering::SeqCst) {
            return false;
        }
        self.unpacking.store(false, Ordering::SeqCst);
        self.done.store(0, Ordering::SeqCst);
        self.total.store(0, Ordering::SeqCst);
        self.error.lock().unwrap().clear();
        true
    }
    pub fn finish(&self, result: Result<(), String>) {
        if let Err(e) = result {
            *self.error.lock().unwrap() = e;
        }
        self.running.store(false, Ordering::SeqCst);
    }
}

pub fn status(dir: &Path, p: &Progress) -> Value {
    let about = fs::read_to_string(dir.join(FOLDER).join("about.json"))
        .ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok());
    json!({
        "ready": about.is_some(),
        "about": about,
        "running": p.running.load(Ordering::SeqCst),
        "unpacking": p.unpacking.load(Ordering::SeqCst),
        "done": p.done.load(Ordering::SeqCst),
        "total": p.total.load(Ordering::SeqCst),
        "error": *p.error.lock().unwrap(),
    })
}

/// One platform's games as JSON text; only the known file names can be asked for.
pub fn platform(dir: &Path, name: &str) -> Result<String, String> {
    if !PLATFORMS.iter().any(|(_, f)| *f == name) {
        return Err(format!("not a platform: {name}"));
    }
    fs::read_to_string(dir.join(FOLDER).join(format!("{name}.json"))).map_err(|e| e.to_string())
}

/// Download, boil down, swap in. The old list stays in use until the new one is complete.
pub fn refresh(dir: &Path, p: &Progress, date: &str) -> Result<(), String> {
    let zip = dir.join("game-list.zip.part");
    let fresh = dir.join("Game list.part");
    let result = (|| {
        download(&zip, p)?;
        p.unpacking.store(true, Ordering::SeqCst);
        let _ = fs::remove_dir_all(&fresh);
        fs::create_dir_all(&fresh).map_err(|e| e.to_string())?;
        let file = fs::File::open(&zip).map_err(|e| e.to_string())?;
        let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
        let xml = archive.by_name("Metadata.xml").map_err(|e| e.to_string())?;
        p.total.store(xml.size(), Ordering::SeqCst);
        p.done.store(0, Ordering::SeqCst);
        let counted = Counted { inner: xml, p };
        build(BufReader::with_capacity(1 << 18, counted), &fresh, date)?;
        let dest = dir.join(FOLDER);
        let _ = fs::remove_dir_all(&dest);
        fs::rename(&fresh, &dest).map_err(|e| e.to_string())
    })();
    let _ = fs::remove_file(&zip);
    let _ = fs::remove_dir_all(&fresh);
    result
}

struct Counted<'a, R> {
    inner: R,
    p: &'a Progress,
}
impl<R: Read> Read for Counted<'_, R> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        let n = self.inner.read(buf)?;
        self.p.done.fetch_add(n as u64, Ordering::Relaxed);
        Ok(n)
    }
}

fn download(to: &Path, p: &Progress) -> Result<(), String> {
    let resp = crate::web(None)
        .get(SOURCE)
        .call()
        .map_err(|e| e.to_string())?;
    let size = resp
        .header("content-length")
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(0);
    p.total.store(size, Ordering::SeqCst);
    let mut file = fs::File::create(to).map_err(|e| e.to_string())?;
    // far above today's size, so a broken server can't fill the disk
    let mut body = Counted { inner: resp.into_reader().take(1_000_000_000), p };
    std::io::copy(&mut body, &mut file).map_err(|e| e.to_string())?;
    file.flush().map_err(|e| e.to_string())?;
    let got = p.done.load(Ordering::SeqCst);
    if size > 0 && got != size {
        return Err(format!("the download stopped early ({got} of {size} bytes)"));
    }
    Ok(())
}

#[derive(Default)]
struct Game {
    platform: usize,
    title: String,
    year: String,
    developer: String,
    genre: String,
    names: Vec<String>,
    /// (rank, region, file): the plain front scans when there are any, else the next best kind
    boxes: Vec<(u8, String, String)>,
}

/// Reads the XML as a stream: each record is a flat element with one level of children.
pub fn build<R: BufRead>(input: R, out: &Path, date: &str) -> Result<(), String> {
    let mut xml = Reader::from_reader(input);
    let mut buf = Vec::new();
    let mut games: HashMap<u64, Game> = HashMap::new();
    let (mut depth, mut record, mut field) = (0u32, String::new(), String::new());
    let mut text = String::new();
    let mut row: HashMap<String, String> = HashMap::new();
    loop {
        match xml.read_event_into(&mut buf).map_err(|e| e.to_string())? {
            Event::Start(e) => {
                depth += 1;
                let name = e.name().as_ref().to_string();
                if depth == 2 {
                    record = name;
                    row.clear();
                } else if depth == 3 {
                    field = name;
                }
                text.clear();
            }
            Event::Text(t) if depth == 3 => text.push_str(&t),
            // &amp; and the like come as events of their own
            Event::GeneralRef(r) if depth == 3 => match r.resolve_char_ref().map_err(|e| e.to_string())? {
                Some(c) => text.push(c),
                None => text.push_str(resolve_xml_entity(&r).unwrap_or("")),
            },
            Event::CData(t) if depth == 3 => text.push_str(&t),
            Event::End(_) => {
                if depth == 3 {
                    row.insert(std::mem::take(&mut field), std::mem::take(&mut text));
                } else if depth == 2 {
                    keep(&record, &mut row, &mut games);
                }
                depth = depth.saturating_sub(1);
            }
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }
    if games.is_empty() {
        return Err("the downloaded list held no games".into());
    }
    let mut lists: Vec<Vec<(String, Value)>> = PLATFORMS.iter().map(|_| Vec::new()).collect();
    let total = games.len();
    for (_, mut g) in games {
        let best = g.boxes.iter().map(|b| b.0).min().unwrap_or(0);
        g.boxes.retain(|b| b.0 == best);
        let mut v = json!({ "t": g.title });
        for (k, s) in [("y", g.year), ("d", g.developer), ("g", g.genre)] {
            if !s.is_empty() {
                v[k] = json!(s);
            }
        }
        if !g.names.is_empty() {
            v["a"] = json!(g.names);
        }
        if !g.boxes.is_empty() {
            v["b"] = json!(g.boxes.iter().map(|b| [&b.1, &b.2]).collect::<Vec<_>>());
        }
        lists[g.platform].push((g.title, v));
    }
    for (n, list) in lists.iter_mut().enumerate() {
        list.sort_by(|a, b| a.0.cmp(&b.0));
        let rows: Vec<&Value> = list.iter().map(|l| &l.1).collect();
        let text = serde_json::to_string(&rows).map_err(|e| e.to_string())?;
        fs::write(out.join(format!("{}.json", PLATFORMS[n].1)), text).map_err(|e| e.to_string())?;
    }
    fs::write(out.join("about.json"), json!({ "on": date, "games": total }).to_string()).map_err(|e| e.to_string())
}

fn keep(record: &str, row: &mut HashMap<String, String>, games: &mut HashMap<u64, Game>) {
    let Some(id) = row.get("DatabaseID").and_then(|v| v.parse::<u64>().ok()) else {
        return;
    };
    let mut take = |k: &str| row.remove(k).unwrap_or_default();
    match record {
        "Game" => {
            let platform = take("Platform");
            let Some(platform) = PLATFORMS.iter().position(|(n, _)| *n == platform) else {
                return;
            };
            let mut year: String = take("ReleaseDate").chars().take(4).collect();
            if year.is_empty() {
                year = take("ReleaseYear");
            }
            let g = games.entry(id).or_default();
            g.platform = platform;
            g.title = take("Name");
            g.year = year;
            g.developer = take("Developer");
            g.genre = take("Genres").replace(';', ",").replace(" ,", ",");
        }
        // the file lists every game first, so a name or picture without one belongs to another platform
        "GameAlternateName" => {
            if let Some(g) = games.get_mut(&id) {
                let name = take("AlternateName");
                if !name.is_empty() && name != g.title && !g.names.contains(&name) {
                    g.names.push(name);
                }
            }
        }
        "GameImage" => {
            let rank = match row.get("Type").map(String::as_str) {
                Some("Box - Front") => 0,
                Some("Box - Front - Reconstructed") => 1,
                Some("Fanart - Box - Front") => 2,
                _ => return,
            };
            if let Some(g) = games.get_mut(&id) {
                let region = row.remove("Region").unwrap_or_default();
                let file = row.remove("FileName").unwrap_or_default();
                if !file.is_empty() {
                    g.boxes.push((rank, region, file));
                }
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_platforms_names_and_the_best_box() {
        let xml = r#"<?xml version="1.0" standalone="yes"?><LaunchBox>
<Game><Name>Ratchet &amp; Clank</Name><ReleaseDate>2016-04-12T00:00:00</ReleaseDate><DatabaseID>1</DatabaseID><Platform>Sony Playstation 4</Platform><Genres>Action; Platform</Genres><Developer>Insomniac Games</Developer></Game>
<Game><Name>Other</Name><DatabaseID>2</DatabaseID><Platform>Amstrad CPC</Platform><Genres /></Game>
<Game><Name>Bare</Name><ReleaseYear>1999</ReleaseYear><DatabaseID>3</DatabaseID><Platform>Sony Playstation</Platform><Genres /></Game>
<Platform><Name>Sony Playstation</Name></Platform>
<GameAlternateName><AlternateName>R&#38;C &lt;3</AlternateName><DatabaseID>1</DatabaseID></GameAlternateName>
<GameImage><DatabaseID>1</DatabaseID><FileName>eu.jpg</FileName><Type>Box - Front</Type><Region>Europe</Region></GameImage>
<GameImage><DatabaseID>1</DatabaseID><FileName>fan.jpg</FileName><Type>Fanart - Box - Front</Type></GameImage>
<GameImage><DatabaseID>1</DatabaseID><FileName>back.jpg</FileName><Type>Box - Back</Type></GameImage>
<GameImage><DatabaseID>2</DatabaseID><FileName>x.jpg</FileName><Type>Box - Front</Type></GameImage>
</LaunchBox>"#;
        let out = std::env::temp_dir().join(format!("ma-games-{}", std::process::id()));
        fs::create_dir_all(&out).unwrap();
        build(xml.as_bytes(), &out, "2026-12-18").unwrap();
        let read = |n: &str| -> Value { serde_json::from_str(&fs::read_to_string(out.join(n)).unwrap()).unwrap() };
        assert_eq!(
            read("ps4.json"),
            json!([{ "t": "Ratchet & Clank", "y": "2016", "d": "Insomniac Games", "g": "Action, Platform", "a": ["R&C <3"], "b": [["Europe", "eu.jpg"]] }])
        );
        assert_eq!(read("ps1.json"), json!([{ "t": "Bare", "y": "1999" }]));
        assert_eq!(read("about.json")["games"], 2);
        let _ = fs::remove_dir_all(&out);
    }
}
