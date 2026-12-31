use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ErrorKind {
    Unavailable,
    Quota,
    Corrupt,
    Invalid,
    Missing,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LibraryError {
    pub kind: ErrorKind,
    pub message: String,
}

impl LibraryError {
    pub fn new(kind: ErrorKind, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
        }
    }

    pub fn invalid(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Invalid, message)
    }

    pub fn missing(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Missing, message)
    }

    pub fn corrupt(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Corrupt, message)
    }
}

impl From<std::io::Error> for LibraryError {
    fn from(error: std::io::Error) -> Self {
        match error.kind() {
            std::io::ErrorKind::StorageFull | std::io::ErrorKind::QuotaExceeded => {
                Self::new(ErrorKind::Quota, "not enough disk space")
            }
            std::io::ErrorKind::NotFound => {
                Self::new(ErrorKind::Corrupt, "a library file is missing")
            }
            _ => Self::new(
                ErrorKind::Unavailable,
                "the library folder is not available",
            ),
        }
    }
}
