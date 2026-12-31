use std::fmt;

const EXAMPLE_PREFIX: &str = "example-";
const EXAMPLE_SUFFIX_LENGTHS: std::ops::RangeInclusive<usize> = 2..=48;
const UUID_GROUPS: [usize; 5] = [8, 4, 4, 4, 12];

#[derive(Debug, Clone, PartialEq, Eq, Hash, serde::Serialize)]
#[serde(transparent)]
pub struct WallpaperId(String);

impl WallpaperId {
    pub fn parse(text: &str) -> Option<Self> {
        (is_uuid(text) || is_example(text)).then(|| Self(text.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for WallpaperId {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

fn is_lower_hex(byte: u8) -> bool {
    byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte)
}

fn is_uuid(text: &str) -> bool {
    let groups: Vec<&str> = text.split('-').collect();
    groups.len() == UUID_GROUPS.len()
        && groups
            .iter()
            .zip(UUID_GROUPS)
            .all(|(group, length)| group.len() == length && group.bytes().all(is_lower_hex))
}

fn is_example(text: &str) -> bool {
    let Some(suffix) = text.strip_prefix(EXAMPLE_PREFIX) else {
        return false;
    };
    let is_alphanumeric = |byte: u8| byte.is_ascii_digit() || byte.is_ascii_lowercase();
    EXAMPLE_SUFFIX_LENGTHS.contains(&suffix.len())
        && suffix.bytes().next().is_some_and(is_alphanumeric)
        && suffix
            .bytes()
            .all(|byte| is_alphanumeric(byte) || byte == b'-')
}

#[cfg(test)]
mod tests {
    use super::*;

    const UUID: &str = "0b9f3c1e-4d2a-4e8b-9c7d-1a2b3c4d5e6f";

    #[test]
    fn accepts_a_lowercase_uuid() {
        assert_eq!(WallpaperId::parse(UUID).unwrap().as_str(), UUID);
    }

    #[test]
    fn accepts_example_ids() {
        assert!(WallpaperId::parse("example-plasma").is_some());
        assert!(WallpaperId::parse("example-a1").is_some());
        assert!(WallpaperId::parse("example-deep-rain").is_some());
    }

    #[test]
    fn rejects_an_uppercase_uuid() {
        assert!(WallpaperId::parse(&UUID.to_uppercase()).is_none());
    }

    #[test]
    fn rejects_path_traversal_and_separators() {
        for text in [
            "..",
            "../example-plasma",
            "example-../x",
            "example-a/b",
            "example-a\\b",
            "C:\\example-plasma",
            "/example-plasma",
            "",
        ] {
            assert!(WallpaperId::parse(text).is_none(), "{text}");
        }
    }

    #[test]
    fn rejects_malformed_example_ids() {
        assert!(WallpaperId::parse("example-").is_none());
        assert!(WallpaperId::parse("example-a").is_none());
        assert!(WallpaperId::parse("example--a").is_none());
        assert!(WallpaperId::parse("example-Plasma").is_none());
        assert!(WallpaperId::parse(&format!("example-{}", "a".repeat(49))).is_none());
        assert!(WallpaperId::parse(&format!("example-{}", "a".repeat(48))).is_some());
        assert!(WallpaperId::parse("plasma").is_none());
    }

    #[test]
    fn rejects_malformed_uuids() {
        assert!(WallpaperId::parse("0b9f3c1e-4d2a-4e8b-9c7d-1a2b3c4d5e6").is_none());
        assert!(WallpaperId::parse("0b9f3c1e4d2a4e8b9c7d1a2b3c4d5e6f").is_none());
        assert!(WallpaperId::parse("0b9f3c1e-4d2a-4e8b-9c7d-1a2b3c4d5e6g").is_none());
    }
}
