use std::fs::{self, File};
use std::io::{ErrorKind as IoErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use serde::{Deserialize, Serialize};

use super::error::LibraryError;
use super::id::WallpaperId;
use super::package::{MAX_PACKAGE_BYTES, ValidatedPackage};

const PACKAGE_FILE: &str = "package.oleh";
const ENTRY_FILE: &str = "entry.json";
const TEMPORARY_SUFFIX: &str = ".tmp";
static WRITE_SEQUENCE: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Origin {
    Example,
    User,
}

impl Origin {
    pub fn parse(text: &str) -> Option<Self> {
        match text {
            "example" => Some(Self::Example),
            "user" => Some(Self::User),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryRecord {
    pub origin: Origin,
    pub updated_at: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListedEntry {
    pub id: WallpaperId,
    pub origin: Origin,
    pub updated_at: u64,
}

pub struct Library {
    root: PathBuf,
}

impl Library {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    pub fn list(&self) -> Result<Vec<ListedEntry>, LibraryError> {
        let folders = match fs::read_dir(&self.root) {
            Ok(folders) => folders,
            Err(error) if error.kind() == IoErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(error.into()),
        };
        let mut entries = Vec::new();
        for folder in folders.flatten() {
            let name = folder.file_name();
            let Some(id) = name.to_str().and_then(WallpaperId::parse) else {
                eprintln!("library: skipping a folder that is not a wallpaper id");
                continue;
            };
            match read_record(&folder.path()) {
                Ok(record) => entries.push(ListedEntry {
                    id,
                    origin: record.origin,
                    updated_at: record.updated_at,
                }),
                Err(reason) => eprintln!("library: skipping {id}: {reason}"),
            }
        }
        entries.sort_by(|a, b| a.id.as_str().cmp(b.id.as_str()));
        Ok(entries)
    }

    pub fn record(&self, id: &WallpaperId) -> Result<EntryRecord, LibraryError> {
        read_record(&self.existing_folder(id)?).map_err(LibraryError::corrupt)
    }

    pub fn read(&self, id: &WallpaperId) -> Result<Vec<u8>, LibraryError> {
        let path = self.existing_folder(id)?.join(PACKAGE_FILE);
        let size = fs::metadata(&path)?.len();
        if size > MAX_PACKAGE_BYTES {
            return Err(LibraryError::corrupt("the stored package is too large"));
        }
        let bytes = fs::read(path)?;
        ValidatedPackage::check(bytes)
            .map(ValidatedPackage::into_bytes)
            .map_err(|rejection| rejection.into_corrupt())
    }

    pub fn write(
        &self,
        id: &WallpaperId,
        record: EntryRecord,
        bytes: Vec<u8>,
    ) -> Result<(), LibraryError> {
        let package = ValidatedPackage::check(bytes)?;
        let folder = self.folder(id);
        fs::create_dir_all(&folder)?;
        write_atomically(&folder.join(PACKAGE_FILE), package.as_bytes())?;
        let entry = serde_json::to_vec(&record)
            .map_err(|_| LibraryError::invalid("the entry cannot be saved"))?;
        write_atomically(&folder.join(ENTRY_FILE), &entry)?;
        Ok(())
    }

    pub fn remove(&self, id: &WallpaperId) -> Result<(), LibraryError> {
        match fs::remove_dir_all(self.folder(id)) {
            Err(error) if error.kind() != IoErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    }

    fn folder(&self, id: &WallpaperId) -> PathBuf {
        self.root.join(id.as_str())
    }

    fn existing_folder(&self, id: &WallpaperId) -> Result<PathBuf, LibraryError> {
        let folder = self.folder(id);
        if folder.join(ENTRY_FILE).is_file() {
            Ok(folder)
        } else {
            Err(LibraryError::missing("no wallpaper with this id"))
        }
    }
}

fn read_record(folder: &Path) -> Result<EntryRecord, String> {
    let bytes = fs::read(folder.join(ENTRY_FILE)).map_err(|error| error.kind().to_string())?;
    serde_json::from_slice(&bytes).map_err(|_| "entry.json is not valid".to_owned())
}

fn write_atomically(target: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut temporary_name = target.as_os_str().to_owned();
    temporary_name.push(format!(
        ".{}-{}{TEMPORARY_SUFFIX}",
        std::process::id(),
        WRITE_SEQUENCE.fetch_add(1, Ordering::Relaxed)
    ));
    let temporary = PathBuf::from(temporary_name);
    let written = File::create(&temporary).and_then(|mut file| {
        file.write_all(bytes)?;
        file.sync_all()
    });
    let result = written.and_then(|()| fs::rename(&temporary, target));
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use tempfile::TempDir;
    use zip::ZipWriter;
    use zip::write::SimpleFileOptions;

    use super::*;
    use crate::library::error::ErrorKind;

    const UUID: &str = "0b9f3c1e-4d2a-4e8b-9c7d-1a2b3c4d5e6f";
    const PLASMA: &[u8] = include_bytes!("../../tests/fixtures/plasma.oleh");

    fn id(text: &str) -> WallpaperId {
        WallpaperId::parse(text).unwrap()
    }

    fn user_record(updated_at: u64) -> EntryRecord {
        EntryRecord {
            origin: Origin::User,
            updated_at,
        }
    }

    fn library() -> (TempDir, Library) {
        let directory = TempDir::new().unwrap();
        let library = Library::new(directory.path().join("wallpapers"));
        (directory, library)
    }

    fn small_package(code: &str) -> Vec<u8> {
        let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, content) in [("manifest.json", "{}"), ("main.js", code)] {
            writer
                .start_file(name, SimpleFileOptions::default())
                .unwrap();
            writer.write_all(content.as_bytes()).unwrap();
        }
        writer.finish().unwrap().into_inner()
    }

    #[test]
    fn lists_nothing_before_the_folder_exists() {
        let (_directory, library) = library();
        assert_eq!(library.list().unwrap(), []);
    }

    #[test]
    fn writes_then_reads_the_same_bytes() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(10), PLASMA.to_vec())
            .unwrap();
        assert_eq!(library.read(&id(UUID)).unwrap(), PLASMA);
    }

    #[test]
    fn lists_what_was_written() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(10), PLASMA.to_vec())
            .unwrap();
        library
            .write(
                &id("example-plasma"),
                EntryRecord {
                    origin: Origin::Example,
                    updated_at: 5,
                },
                PLASMA.to_vec(),
            )
            .unwrap();
        let listed = library.list().unwrap();
        assert_eq!(listed.len(), 2);
        assert_eq!(listed[0].id, id(UUID));
        assert_eq!(listed[0].origin, Origin::User);
        assert_eq!(listed[0].updated_at, 10);
        assert_eq!(listed[1].origin, Origin::Example);
    }

    #[test]
    fn overwrites_an_existing_wallpaper() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(1), small_package("a"))
            .unwrap();
        library
            .write(&id(UUID), user_record(2), small_package("b"))
            .unwrap();
        assert_eq!(library.read(&id(UUID)).unwrap(), small_package("b"));
        assert_eq!(library.list().unwrap()[0].updated_at, 2);
    }

    #[test]
    fn refuses_an_invalid_package_without_touching_the_disk() {
        let (_directory, library) = library();
        let error = library
            .write(&id(UUID), user_record(1), b"not a zip".to_vec())
            .unwrap_err();
        assert_eq!(error.kind, ErrorKind::Invalid);
        assert_eq!(library.list().unwrap(), []);
        assert!(!library.root.join(UUID).exists());
    }

    #[test]
    fn keeps_the_old_package_when_a_new_invalid_one_is_refused() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(1), small_package("a"))
            .unwrap();
        assert!(
            library
                .write(&id(UUID), user_record(2), b"nope".to_vec())
                .is_err()
        );
        assert_eq!(library.read(&id(UUID)).unwrap(), small_package("a"));
    }

    fn leftover_temporaries(folder: &Path) -> Vec<String> {
        fs::read_dir(folder)
            .unwrap()
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .filter(|name| name.ends_with(TEMPORARY_SUFFIX))
            .collect()
    }

    #[test]
    fn a_write_that_fails_leaves_no_package_and_no_temporary_file() {
        let (_directory, library) = library();
        let folder = library.root.join(UUID);
        fs::create_dir_all(folder.join(PACKAGE_FILE)).unwrap();
        let error = library
            .write(&id(UUID), user_record(1), PLASMA.to_vec())
            .unwrap_err();
        assert_eq!(error.kind, ErrorKind::Unavailable);
        assert!(folder.join(PACKAGE_FILE).is_dir());
        assert!(!folder.join(ENTRY_FILE).exists());
        assert_eq!(leftover_temporaries(&folder), Vec::<String>::new());
    }

    #[test]
    fn concurrent_writes_to_one_id_leave_one_whole_package() {
        let (_directory, library) = library();
        let library = std::sync::Arc::new(library);
        let handles: Vec<_> = ["a", "b", "c", "d"]
            .into_iter()
            .map(|code| {
                let library = library.clone();
                std::thread::spawn(move || {
                    library
                        .write(&id(UUID), user_record(1), small_package(code))
                        .unwrap();
                })
            })
            .collect();
        for handle in handles {
            handle.join().unwrap();
        }
        let stored = library.read(&id(UUID)).unwrap();
        assert!(
            ["a", "b", "c", "d"]
                .iter()
                .any(|code| stored == small_package(code))
        );
        assert_eq!(
            leftover_temporaries(&library.root.join(UUID)),
            Vec::<String>::new()
        );
    }

    #[test]
    fn skips_a_corrupted_folder_when_listing() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(1), PLASMA.to_vec())
            .unwrap();
        let broken = library.root.join("example-broken");
        fs::create_dir_all(&broken).unwrap();
        fs::write(broken.join(ENTRY_FILE), b"{not json").unwrap();
        fs::create_dir_all(library.root.join("example-empty")).unwrap();
        fs::create_dir_all(library.root.join("not an id")).unwrap();
        fs::write(library.root.join("stray.txt"), b"x").unwrap();
        let listed = library.list().unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, id(UUID));
    }

    #[test]
    fn reads_the_record_of_one_wallpaper() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(42), PLASMA.to_vec())
            .unwrap();
        assert_eq!(library.record(&id(UUID)).unwrap(), user_record(42));
        assert_eq!(
            library.record(&id("example-never-there")).unwrap_err().kind,
            ErrorKind::Missing
        );
        fs::write(library.root.join(UUID).join(ENTRY_FILE), b"{").unwrap();
        assert_eq!(
            library.record(&id(UUID)).unwrap_err().kind,
            ErrorKind::Corrupt
        );
    }

    #[test]
    fn reading_a_tampered_package_reports_corruption() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(1), PLASMA.to_vec())
            .unwrap();
        fs::write(library.root.join(UUID).join(PACKAGE_FILE), b"garbage").unwrap();
        assert_eq!(
            library.read(&id(UUID)).unwrap_err().kind,
            ErrorKind::Corrupt
        );
    }

    #[test]
    fn reading_an_unknown_id_is_missing() {
        let (_directory, library) = library();
        assert_eq!(
            library.read(&id(UUID)).unwrap_err().kind,
            ErrorKind::Missing
        );
    }

    #[test]
    fn reading_a_folder_without_an_entry_is_missing() {
        let (_directory, library) = library();
        let folder = library.root.join(UUID);
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join(PACKAGE_FILE), PLASMA).unwrap();
        assert_eq!(
            library.read(&id(UUID)).unwrap_err().kind,
            ErrorKind::Missing
        );
    }

    #[test]
    fn reading_an_oversized_package_is_corrupt() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(1), PLASMA.to_vec())
            .unwrap();
        let planted = fs::File::create(library.root.join(UUID).join(PACKAGE_FILE)).unwrap();
        planted.set_len(MAX_PACKAGE_BYTES + 1).unwrap();
        assert_eq!(
            library.read(&id(UUID)).unwrap_err().kind,
            ErrorKind::Corrupt
        );
    }

    #[test]
    fn removes_a_wallpaper_and_ignores_a_missing_one() {
        let (_directory, library) = library();
        library
            .write(&id(UUID), user_record(1), PLASMA.to_vec())
            .unwrap();
        library.remove(&id(UUID)).unwrap();
        assert_eq!(library.list().unwrap(), []);
        library.remove(&id(UUID)).unwrap();
        library.remove(&id("example-never-there")).unwrap();
    }

    #[test]
    fn serializes_the_listing_for_the_frontend() {
        let entry = ListedEntry {
            id: id(UUID),
            origin: Origin::Example,
            updated_at: 7,
        };
        assert_eq!(
            serde_json::to_string(&entry).unwrap(),
            format!(r#"{{"id":"{UUID}","origin":"example","updatedAt":7}}"#)
        );
    }

    #[test]
    fn serializes_errors_without_paths() {
        let error: LibraryError = std::io::Error::from(IoErrorKind::PermissionDenied).into();
        assert_eq!(
            serde_json::to_string(&error).unwrap(),
            r#"{"kind":"unavailable","message":"the library folder is not available"}"#
        );
    }
}
