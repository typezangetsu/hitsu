//! For tests (Hitsu's tools/test-desktop.cjs): hitsu::call on a data folder, one JSON request per line on stdin,
//! `{"what":…,"with":{…}}`, answered with `{"ok":…}` or `{"error":…}`.
use serde_json::{json, Value};
use std::{io::BufRead, path::PathBuf};

fn main() {
    let dir = PathBuf::from(std::env::args().nth(1).expect("a data folder"));
    for line in std::io::stdin().lock().lines() {
        let ask: Value = serde_json::from_str(&line.unwrap()).unwrap();
        let r = hakobune_core::hitsu::call(&dir, &dir.with_extension("keys"), ask["what"].as_str().unwrap_or(""), &ask["with"]);
        println!("{}", r.map_or_else(|e| json!({ "error": e }), |v| json!({ "ok": v })));
    }
}
