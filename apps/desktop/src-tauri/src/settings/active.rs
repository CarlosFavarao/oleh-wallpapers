use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::library::WallpaperId;

pub const MAX_PARAMS_BYTES: usize = 64 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ActiveError {
    #[error("invalid wallpaper id")]
    Id,
    #[error("params must be an object")]
    NotAnObject,
    #[error("param {0:?} must be a number, a string or a boolean")]
    NotPrimitive(String),
    #[error("params must be at most {MAX_PARAMS_BYTES} bytes as JSON")]
    TooLarge,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(transparent)]
pub struct Params(Map<String, Value>);

impl Params {
    pub fn parse(value: Value) -> Result<Self, ActiveError> {
        let Value::Object(params) = value else {
            return Err(ActiveError::NotAnObject);
        };
        if let Some((name, _)) = params.iter().find(|(_, value)| !is_primitive(value)) {
            return Err(ActiveError::NotPrimitive(name.clone()));
        }
        let size = serde_json::to_vec(&params).map_or(usize::MAX, |json| json.len());
        if size > MAX_PARAMS_BYTES {
            return Err(ActiveError::TooLarge);
        }
        Ok(Self(params))
    }
}

fn is_primitive(value: &Value) -> bool {
    matches!(value, Value::Number(_) | Value::String(_) | Value::Bool(_))
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ActiveWallpaper {
    pub id: WallpaperId,
    pub params: Params,
}

#[derive(Deserialize)]
struct StoredActive {
    primary: Option<StoredWallpaper>,
}

#[derive(Deserialize)]
struct StoredWallpaper {
    id: String,
    params: Value,
}

impl ActiveWallpaper {
    pub fn parse(id: &str, params: Value) -> Result<Self, ActiveError> {
        Ok(Self {
            id: WallpaperId::parse(id).ok_or(ActiveError::Id)?,
            params: Params::parse(params)?,
        })
    }

    pub fn from_stored(active: Value) -> Result<Option<Self>, String> {
        let stored: StoredActive =
            serde_json::from_value(active).map_err(|error| error.to_string())?;
        stored
            .primary
            .map(|wallpaper| Self::parse(&wallpaper.id, wallpaper.params))
            .transpose()
            .map_err(|error| error.to_string())
    }

    pub fn to_stored(active: Option<&Self>) -> Value {
        serde_json::json!({ "primary": active })
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    const UUID: &str = "0b9f3c1e-4d2a-4e8b-9c7d-1a2b3c4d5e6f";

    fn stored(primary: Value) -> Value {
        json!({ "primary": primary })
    }

    #[test]
    fn accepts_a_flat_object_of_primitives() {
        let params = json!({ "speed": 1.5, "palette": "fire", "trails": true, "count": 3 });
        let active = ActiveWallpaper::parse(UUID, params.clone()).unwrap();
        assert_eq!(active.id.as_str(), UUID);
        assert_eq!(serde_json::to_value(&active.params).unwrap(), params);
    }

    #[test]
    fn rejects_nested_params_and_nulls() {
        for (name, value) in [
            ("nested", json!({ "a": 1 })),
            ("list", json!([1, 2])),
            ("nothing", Value::Null),
        ] {
            let params = json!({ "ok": 1, name: value });
            assert_eq!(
                ActiveWallpaper::parse(UUID, params),
                Err(ActiveError::NotPrimitive(name.to_owned()))
            );
        }
    }

    #[test]
    fn rejects_params_that_are_not_an_object() {
        for params in [json!([]), json!("speed"), json!(3), Value::Null] {
            assert_eq!(
                ActiveWallpaper::parse(UUID, params),
                Err(ActiveError::NotAnObject)
            );
        }
    }

    #[test]
    fn rejects_params_larger_than_the_limit() {
        let wrapper = r#"{"text":""}"#.len();
        let fits = json!({ "text": "a".repeat(MAX_PARAMS_BYTES - wrapper) });
        assert!(ActiveWallpaper::parse(UUID, fits).is_ok());
        let over = json!({ "text": "a".repeat(MAX_PARAMS_BYTES - wrapper + 1) });
        assert_eq!(
            ActiveWallpaper::parse(UUID, over),
            Err(ActiveError::TooLarge)
        );
    }

    #[test]
    fn rejects_an_invalid_id() {
        assert_eq!(
            ActiveWallpaper::parse("../escape", json!({})),
            Err(ActiveError::Id)
        );
    }

    #[test]
    fn round_trips_through_the_stored_shape() {
        let active = ActiveWallpaper::parse("example-plasma", json!({ "speed": 2 })).unwrap();
        let value = ActiveWallpaper::to_stored(Some(&active));
        assert_eq!(
            value,
            stored(json!({ "id": "example-plasma", "params": { "speed": 2 } }))
        );
        assert_eq!(ActiveWallpaper::from_stored(value), Ok(Some(active)));
    }

    #[test]
    fn reads_no_active_wallpaper_from_an_empty_slot() {
        assert_eq!(
            ActiveWallpaper::from_stored(ActiveWallpaper::to_stored(None)),
            Ok(None)
        );
        assert_eq!(ActiveWallpaper::from_stored(json!({})), Ok(None));
    }

    #[test]
    fn refuses_garbage_in_the_stored_shape() {
        for garbage in [
            json!("primary"),
            json!([]),
            stored(json!("example-plasma")),
            stored(json!({ "id": "../escape", "params": {} })),
            stored(json!({ "id": UUID })),
            stored(json!({ "id": UUID, "params": { "deep": { "x": 1 } } })),
            stored(json!({ "id": 7, "params": {} })),
        ] {
            assert!(
                ActiveWallpaper::from_stored(garbage.clone()).is_err(),
                "{garbage}"
            );
        }
    }
}
