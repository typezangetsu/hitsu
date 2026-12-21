//! Reading other collection apps' exports, so a library can move into Hakobune. The page reads plain CSV files
//! itself; this opens what a web page can't: a zip around the CSV (PriceCharting's "collection.zip") and a GAMEYE
//! restore point (.ged), which is a zip holding the app's SQLite database. Everything is read-only and returned as
//! JSON for the page to map onto its own fields.

use std::io::{Cursor, Read, Write};

const SQLITE_MAGIC: &[u8] = b"SQLite format 3\0";
const MAX_FILE: u64 = 200_000_000;

/// `{"kind":"csv","name":…,"text":…}` for a zipped CSV, `{"kind":"gameye","rows":[…]}` for a GAMEYE backup.
pub fn open_import(bytes: &[u8]) -> Result<String, String> {
    if bytes.starts_with(SQLITE_MAGIC) {
        return gameye(bytes.to_vec());
    }
    if !bytes.starts_with(b"PK") {
        return Err("This isn't a zip, a GAMEYE backup or a CSV file".into());
    }
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| format!("Couldn't open the zip: {e}"))?;
    let names: Vec<String> = zip.file_names().flatten().map(|n| n.into_owned()).collect();
    let read = |zip: &mut zip::ZipArchive<Cursor<&[u8]>>, name: &str| -> Result<Vec<u8>, String> {
        let f = zip.by_name(name).map_err(|e| e.to_string())?;
        if f.size() > MAX_FILE {
            return Err(format!("{name} is too large"));
        }
        let mut out = Vec::new();
        f.take(MAX_FILE).read_to_end(&mut out).map_err(|e| e.to_string())?;
        Ok(out)
    };
    if let Some(db) = names.iter().find(|n| n.ends_with("ownership_database.db")) {
        let bytes = read(&mut zip, db)?;
        return gameye(bytes);
    }
    if let Some(csv) = names.iter().find(|n| n.to_lowercase().ends_with(".csv")) {
        let text = String::from_utf8(read(&mut zip, csv)?).map_err(|_| format!("{csv} isn't UTF-8 text"))?;
        return Ok(serde_json::json!({ "kind": "csv", "name": csv, "text": text }).to_string());
    }
    Err(format!("Nothing to import in this zip (it holds: {})", names.join(", ")))
}

/// GAMEYE keeps the collection in the "ownership" table: one row per owned copy, with numeric platform and country
/// ids that the page translates. SQLite needs a file, so the database goes to a temporary file that is removed after.
fn gameye(db: Vec<u8>) -> Result<String, String> {
    if !db.starts_with(SQLITE_MAGIC) {
        return Err("The GAMEYE backup's database isn't readable".into());
    }
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_nanos());
    let tmp = std::env::temp_dir().join(format!("hakobune-import-{}-{now}.db", std::process::id()));
    // create_new: the temp folder can be shared, so never write through a file or link that's already there
    std::fs::File::create_new(&tmp)
        .and_then(|mut f| f.write_all(&db))
        .map_err(|e| e.to_string())?;
    let rows = (|| -> rusqlite::Result<Vec<serde_json::Value>> {
        let conn = rusqlite::Connection::open_with_flags(&tmp, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let mut st = conn.prepare(
            "SELECT title, platform_id, country_id, ownership_mask, paid, note, created_at, category_id \
             FROM ownership ORDER BY id",
        )?;
        let rows = st
            .query_map([], |r| {
                Ok(serde_json::json!({
                    "title": r.get::<_, Option<String>>(0)?,
                    "platform": r.get::<_, Option<i64>>(1)?,
                    "country": r.get::<_, Option<i64>>(2)?,
                    "mask": r.get::<_, Option<i64>>(3)?,
                    "paid": r.get::<_, Option<i64>>(4)?,
                    "note": r.get::<_, Option<String>>(5)?,
                    "created": r.get::<_, Option<i64>>(6)?,
                    "category": r.get::<_, Option<i64>>(7)?,
                }))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(rows)
    })();
    let _ = std::fs::remove_file(&tmp);
    let rows = rows.map_err(|e| format!("Couldn't read the GAMEYE database: {e}"))?;
    Ok(serde_json::json!({ "kind": "gameye", "rows": rows }).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn zipped(name: &str, bytes: &[u8]) -> Vec<u8> {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        zip.start_file(name, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(bytes).unwrap();
        zip.finish().unwrap().into_inner()
    }

    #[test]
    fn opens_a_zipped_csv_and_a_gameye_backup() {
        let csv = open_import(&zipped("collection.csv", b"id,title\n1,Akira\n")).unwrap();
        assert!(csv.contains(r#""kind":"csv""#) && csv.contains("Akira"));

        let file = std::env::temp_dir().join(format!("ma-gameye-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&file);
        let db = rusqlite::Connection::open(&file).unwrap();
        db.execute_batch(
            "CREATE TABLE ownership (id INTEGER, title TEXT, platform_id INTEGER, country_id INTEGER, ownership_mask INTEGER, \
             paid INTEGER, note TEXT, created_at INTEGER, category_id INTEGER); \
             INSERT INTO ownership VALUES (1, 'Ico', 11, 15, 7, 1250, NULL, 1700000000, 0);",
        )
        .unwrap();
        db.close().unwrap();
        let bytes = std::fs::read(&file).unwrap();
        let _ = std::fs::remove_file(&file);
        let rows = open_import(&zipped("x/ownership_database.db", &bytes)).unwrap();
        assert!(rows.contains(r#""title":"Ico""#) && rows.contains(r#""paid":1250"#));
        assert!(open_import(b"hello").is_err());
        assert!(open_import(&zipped("a.txt", b"x")).is_err());
    }
}
