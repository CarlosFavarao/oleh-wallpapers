use std::collections::HashSet;
use std::io::{Cursor, Read};

use zip::{ExtraField, ZipArchive};

use super::error::LibraryError;

const KB: u64 = 1024;
const MB: u64 = 1024 * KB;
pub const MAX_PACKAGE_BYTES: u64 = 5 * MB;
const MAX_UNPACKED_BYTES: u64 = 5 * MB;
const MAX_SPRITES: usize = 32;
const MAX_SPRITE_FILE_BYTES: u64 = 3 * MB / 2;
const MAX_QUOTED_NAME: usize = 80;
const MAX_SPRITE_NAME_LENGTH: usize = 32;
const SPRITES_FOLDER: &str = "sprites/";
const MANIFEST: &str = "manifest.json";
const MAIN: &str = "main.js";

const FIXED_FILE_LIMITS: [(&str, u64); 5] = [
    (MANIFEST, MAX_UNPACKED_BYTES),
    (MAIN, MB),
    ("graph.json", 256 * KB),
    ("preview.webp", 512 * KB),
    ("README.md", MAX_UNPACKED_BYTES),
];

#[derive(Debug, PartialEq, Eq)]
pub struct PackageRejection(String);

impl PackageRejection {
    fn new(message: impl Into<String>) -> Self {
        Self(message.into())
    }

    fn about(name: &str, message: &str) -> Self {
        let quoted: String = name.chars().take(MAX_QUOTED_NAME).collect();
        Self(format!("\"{quoted}\" {message}"))
    }

    pub fn into_corrupt(self) -> LibraryError {
        LibraryError::corrupt(self.0)
    }
}

impl std::fmt::Display for PackageRejection {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl From<PackageRejection> for LibraryError {
    fn from(rejection: PackageRejection) -> Self {
        LibraryError::invalid(rejection.0)
    }
}

#[derive(Debug)]
pub struct ValidatedPackage(Vec<u8>);

impl ValidatedPackage {
    pub fn check(bytes: Vec<u8>) -> Result<Self, PackageRejection> {
        inspect(&bytes)?;
        Ok(Self(bytes))
    }

    pub fn as_bytes(&self) -> &[u8] {
        &self.0
    }

    pub fn into_bytes(self) -> Vec<u8> {
        self.0
    }
}

fn is_sprite_name(name: &str) -> bool {
    let mut bytes = name.bytes();
    let is_alphanumeric = |byte: u8| byte.is_ascii_digit() || byte.is_ascii_lowercase();
    name.len() <= MAX_SPRITE_NAME_LENGTH
        && bytes.next().is_some_and(is_alphanumeric)
        && bytes.all(|byte| is_alphanumeric(byte) || byte == b'-')
}

fn is_sprite_entry(entry: &str) -> bool {
    entry
        .strip_prefix(SPRITES_FOLDER)
        .and_then(|rest| rest.strip_suffix(".json"))
        .is_some_and(is_sprite_name)
}

fn limit_of(entry: &str) -> Option<u64> {
    FIXED_FILE_LIMITS
        .iter()
        .find(|(name, _)| *name == entry)
        .map(|(_, limit)| *limit)
        .or_else(|| is_sprite_entry(entry).then_some(MAX_SPRITE_FILE_BYTES))
}

fn describe_rejected_name(entry: &str) -> PackageRejection {
    if entry.starts_with(SPRITES_FOLDER) {
        return PackageRejection::about(
            entry,
            "is not allowed; sprites must be sprites/<name>.json with a lowercase name of up to 32 characters",
        );
    }
    let base = entry.rsplit(['/', '\\']).next().unwrap_or("");
    if FIXED_FILE_LIMITS.iter().any(|(name, _)| *name == base) {
        return PackageRejection::about(
            entry,
            "is inside a folder; files must be at the root of the zip",
        );
    }
    PackageRejection::about(entry, "is not an accepted file name")
}

fn inspect(bytes: &[u8]) -> Result<(), PackageRejection> {
    if bytes.len() as u64 > MAX_PACKAGE_BYTES {
        return Err(PackageRejection::new(
            "package is larger than the 5 MB limit",
        ));
    }
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|_| PackageRejection::new("not a valid zip file"))?;
    if archive.has_duplicate_names() {
        return Err(PackageRejection::new(
            "an entry name appears more than once",
        ));
    }
    archive
        .validate_header_consistency()
        .map_err(|_| PackageRejection::new("zip headers are inconsistent"))?;

    let mut seen = HashSet::new();
    let mut sprites = 0;
    let mut declared_total = 0u64;
    let mut planned = Vec::new();
    for index in 0..archive.len() {
        let entry = archive
            .by_index_raw(index)
            .map_err(|_| PackageRejection::new("not a valid zip file"))?;
        let name = entry
            .name()
            .map_err(|_| PackageRejection::new("an entry has a name that is not valid text"))?
            .into_owned();
        seen.insert(name.clone());
        if entry
            .extra_data_fields()
            .any(|field| matches!(field, ExtraField::UnicodePath(_)))
        {
            return Err(PackageRejection::about(
                &name,
                "has a unicode path field, which is not allowed",
            ));
        }
        if name == SPRITES_FOLDER {
            continue;
        }
        let Some(limit) = limit_of(&name) else {
            return Err(describe_rejected_name(&name));
        };
        if is_sprite_entry(&name) {
            sprites += 1;
            if sprites > MAX_SPRITES {
                return Err(PackageRejection::about(
                    &name,
                    "exceeds the limit of 32 sprites",
                ));
            }
        }
        if entry.size() > limit {
            return Err(PackageRejection::about(
                &name,
                "is larger than its size limit",
            ));
        }
        declared_total += entry.size();
        if declared_total > MAX_UNPACKED_BYTES {
            return Err(PackageRejection::new("unpacked size exceeds 5 MB"));
        }
        planned.push((index, name, limit, entry.size()));
    }

    for required in [MANIFEST, MAIN] {
        if !seen.contains(required) {
            return Err(PackageRejection::about(required, "is missing"));
        }
    }

    let mut unpacked_total = 0u64;
    for (index, name, limit, declared) in planned {
        let entry = archive
            .by_index(index)
            .map_err(|_| PackageRejection::about(&name, "cannot be read"))?;
        let mut content = Vec::new();
        let read = entry
            .take(limit + 1)
            .read_to_end(&mut content)
            .map_err(|_| PackageRejection::about(&name, "has corrupted data"))?
            as u64;
        if read > limit {
            return Err(PackageRejection::about(
                &name,
                "is larger than its size limit",
            ));
        }
        if read != declared {
            return Err(PackageRejection::about(
                &name,
                "declares a size that differs from its data",
            ));
        }
        unpacked_total += read;
        if unpacked_total > MAX_UNPACKED_BYTES {
            return Err(PackageRejection::new("unpacked size exceeds 5 MB"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use zip::write::SimpleFileOptions;
    use zip::{CompressionMethod, ZipWriter};

    use super::*;

    fn build(entries: &[(&str, Vec<u8>)]) -> Vec<u8> {
        let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
        let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, content) in entries {
            writer.start_file(*name, options).unwrap();
            writer.write_all(content).unwrap();
        }
        writer.finish().unwrap().into_inner()
    }

    fn minimal() -> Vec<(&'static str, Vec<u8>)> {
        vec![
            ("manifest.json", b"{}".to_vec()),
            ("main.js", b"export const x = 1;".to_vec()),
        ]
    }

    fn with(extra: &[(&str, Vec<u8>)]) -> Vec<u8> {
        let mut entries: Vec<(&str, Vec<u8>)> = minimal();
        entries.extend(extra.iter().map(|(name, content)| (*name, content.clone())));
        build(&entries)
    }

    fn rejection(bytes: Vec<u8>) -> String {
        ValidatedPackage::check(bytes)
            .expect_err("expected the package to be refused")
            .to_string()
    }

    fn patch_all(bytes: &mut [u8], from: &[u8], to: &[u8]) {
        assert_eq!(from.len(), to.len());
        let mut at = 0;
        while at + from.len() <= bytes.len() {
            if &bytes[at..at + from.len()] == from {
                bytes[at..at + from.len()].copy_from_slice(to);
                at += from.len();
            } else {
                at += 1;
            }
        }
    }

    fn patch_declared_size(bytes: &mut [u8], new_size: u32) {
        let mut at = 0;
        while at + 4 <= bytes.len() {
            let signature = &bytes[at..at + 4];
            let offset = if signature == [0x50, 0x4b, 0x03, 0x04] {
                Some(22)
            } else if signature == [0x50, 0x4b, 0x01, 0x02] {
                Some(24)
            } else {
                None
            };
            if let Some(offset) = offset {
                bytes[at + offset..at + offset + 4].copy_from_slice(&new_size.to_le_bytes());
            }
            at += 1;
        }
    }

    #[test]
    fn accepts_a_minimal_package() {
        assert!(ValidatedPackage::check(with(&[])).is_ok());
    }

    #[test]
    fn accepts_every_accepted_file_and_a_sprites_folder() {
        let bytes = with(&[
            ("graph.json", b"{}".to_vec()),
            ("preview.webp", vec![1; 10]),
            ("README.md", b"# hi".to_vec()),
            ("sprites/", Vec::new()),
            ("sprites/cat.json", b"{}".to_vec()),
        ]);
        assert!(ValidatedPackage::check(bytes).is_ok());
    }

    #[test]
    fn rejects_a_file_that_is_not_a_zip() {
        assert_eq!(rejection(b"not a zip".to_vec()), "not a valid zip file");
    }

    #[test]
    fn rejects_an_entry_that_is_not_accepted() {
        assert!(rejection(with(&[("evil.exe", vec![1])])).contains("not an accepted file name"));
    }

    #[test]
    fn rejects_an_entry_inside_a_folder() {
        assert!(rejection(with(&[("sub/graph.json", vec![1])])).contains("inside a folder"));
    }

    #[test]
    fn rejects_parent_directory_names() {
        assert!(rejection(with(&[("../main.js", vec![1])])).contains("\"../main.js\""));
    }

    #[test]
    fn rejects_backslashes_and_absolute_paths() {
        assert!(!rejection(with(&[("sub\\main.js", vec![1])])).is_empty());
        assert!(!rejection(with(&[("/main.js", vec![1])])).is_empty());
        assert!(!rejection(with(&[("C:/main.js", vec![1])])).is_empty());
    }

    #[test]
    fn rejects_a_sprite_with_a_bad_name() {
        assert!(rejection(with(&[("sprites/Cat.json", vec![1])])).contains("sprites must be"));
        assert!(rejection(with(&[("sprites/a/b.json", vec![1])])).contains("sprites must be"));
        let long = format!("sprites/{}.json", "a".repeat(33));
        assert!(rejection(with(&[(long.as_str(), vec![1])])).contains("sprites must be"));
    }

    #[test]
    fn rejects_a_repeated_name() {
        let mut bytes = build(&[
            ("manifest.json", b"{}".to_vec()),
            ("main.js", b"a".to_vec()),
            ("main.jt", b"b".to_vec()),
        ]);
        patch_all(&mut bytes, b"main.jt", b"main.js");
        assert!(rejection(bytes).contains("more than once"));
    }

    #[test]
    fn rejects_main_over_one_megabyte() {
        let bytes = build(&[
            ("manifest.json", b"{}".to_vec()),
            ("main.js", vec![b' '; 1024 * 1024 + 1]),
        ]);
        assert!(rejection(bytes).contains("larger than its size limit"));
    }

    #[test]
    fn rejects_a_preview_over_512_kilobytes() {
        let bytes = with(&[("preview.webp", vec![0; 512 * 1024 + 1])]);
        assert!(rejection(bytes).contains("larger than its size limit"));
    }

    #[test]
    fn rejects_a_sprite_over_one_and_a_half_megabytes() {
        let bytes = with(&[("sprites/big.json", vec![b' '; 3 * 1024 * 1024 / 2 + 1])]);
        assert!(rejection(bytes).contains("larger than its size limit"));
    }

    #[test]
    fn accepts_files_exactly_at_their_limits() {
        let bytes = build(&[
            ("manifest.json", b"{}".to_vec()),
            ("main.js", vec![b' '; 1024 * 1024]),
            ("preview.webp", vec![0; 512 * 1024]),
            ("graph.json", vec![b' '; 256 * 1024]),
            ("sprites/big.json", vec![b' '; 3 * 1024 * 1024 / 2]),
        ]);
        assert!(ValidatedPackage::check(bytes).is_ok());
    }

    #[test]
    fn rejects_a_local_header_whose_name_differs_from_the_central_one() {
        let mut bytes = with(&[]);
        let local = bytes
            .windows(4)
            .position(|window| window == [0x50, 0x4b, 0x03, 0x04])
            .unwrap();
        let name_at = local + 30;
        assert_eq!(&bytes[name_at..name_at + 13], b"manifest.json");
        bytes[name_at..name_at + 13].copy_from_slice(b"manifest.jsom");
        assert!(rejection(bytes).contains("inconsistent"));
    }

    #[test]
    fn rejects_an_entry_with_a_unicode_path_field() {
        let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
        let plain = SimpleFileOptions::default();
        writer.start_file("manifest.json", plain).unwrap();
        writer.write_all(b"{}").unwrap();
        let mut field = vec![1, 0, 0, 0, 0];
        field.extend_from_slice(b"other.js");
        let mut options = zip::write::FileOptions::<zip::write::ExtendedFileOptions>::default();
        options.add_extra_field(0x7075, field, false).unwrap();
        writer.start_file("main.js", options).unwrap();
        writer.write_all(b"x").unwrap();
        let bytes = writer.finish().unwrap().into_inner();
        assert!(rejection(bytes).contains("unicode path"));
    }

    #[test]
    fn rejects_a_file_over_its_limit_by_declared_size() {
        let bytes = with(&[("graph.json", vec![0; 300 * 1024])]);
        assert!(rejection(bytes).contains("larger than its size limit"));
    }

    #[test]
    fn rejects_a_file_that_lies_about_its_size_and_inflates_past_the_limit() {
        let mut bytes = build(&[
            ("manifest.json", b"{}".to_vec()),
            ("main.js", vec![0; 2 * 1024 * 1024]),
        ]);
        patch_declared_size(&mut bytes, 1000);
        assert!(ValidatedPackage::check(bytes).is_err());
    }

    #[test]
    fn rejects_a_file_that_lies_about_its_size_within_the_limit() {
        let mut bytes = build(&[
            ("manifest.json", b"{}".to_vec()),
            ("main.js", vec![7; 5000]),
        ]);
        patch_declared_size(&mut bytes, 100);
        assert!(ValidatedPackage::check(bytes).is_err());
    }

    #[test]
    fn rejects_a_package_whose_total_unpacked_size_is_too_large() {
        let bytes = build(&[
            ("manifest.json", vec![b' '; 3 * 1024 * 1024]),
            ("main.js", b"x".to_vec()),
            ("README.md", vec![b' '; 3 * 1024 * 1024]),
        ]);
        assert!(bytes.len() < 1024 * 1024);
        assert!(rejection(bytes).contains("unpacked size exceeds 5 MB"));
    }

    #[test]
    fn rejects_a_zip_over_five_megabytes() {
        let bytes = vec![0; 5 * 1024 * 1024 + 1];
        assert!(rejection(bytes).contains("larger than the 5 MB limit"));
    }

    #[test]
    fn rejects_more_than_thirty_two_sprites() {
        let names: Vec<String> = (0..33)
            .map(|index| format!("sprites/s{index}.json"))
            .collect();
        let extra: Vec<(&str, Vec<u8>)> = names
            .iter()
            .map(|name| (name.as_str(), b"{}".to_vec()))
            .collect();
        assert!(rejection(with(&extra)).contains("32 sprites"));
    }

    #[test]
    fn accepts_exactly_thirty_two_sprites() {
        let names: Vec<String> = (0..32)
            .map(|index| format!("sprites/s{index}.json"))
            .collect();
        let extra: Vec<(&str, Vec<u8>)> = names
            .iter()
            .map(|name| (name.as_str(), b"{}".to_vec()))
            .collect();
        assert!(ValidatedPackage::check(with(&extra)).is_ok());
    }

    #[test]
    fn rejects_a_package_without_a_manifest() {
        let bytes = build(&[("main.js", b"x".to_vec())]);
        assert!(rejection(bytes).contains("\"manifest.json\" is missing"));
    }

    #[test]
    fn rejects_a_package_without_main() {
        let bytes = build(&[("manifest.json", b"{}".to_vec())]);
        assert!(rejection(bytes).contains("\"main.js\" is missing"));
    }

    #[test]
    fn accepts_a_package_exported_by_the_engine() {
        let bytes = include_bytes!("../../tests/fixtures/plasma.oleh").to_vec();
        assert!(ValidatedPackage::check(bytes).is_ok());
    }
}
