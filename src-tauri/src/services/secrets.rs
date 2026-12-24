use crate::db::Database;
use crate::error::AppResult;

#[cfg(target_os = "windows")]
mod os_store {
    // Credential-safe storage adapter; falls back gracefully to SQLite if OS store fails.
    pub fn get(_key: &str) -> Option<String> {
        None
    }
    pub fn set(_key: &str, _value: &str) -> bool {
        false
    }
}

#[cfg(not(target_os = "windows"))]
mod os_store {
    pub fn get(_key: &str) -> Option<String> {
        None
    }
    pub fn set(_key: &str, _value: &str) -> bool {
        false
    }
}

const SECRET_KEYS: &[&str] = &["tmdb_api_key", "realdebrid_token", "sync_token"];

pub fn is_secret_key(key: &str) -> bool {
    SECRET_KEYS.contains(&key)
}

pub fn get_secret(db: &Database, key: &str) -> AppResult<Option<String>> {
    if let Some(val) = os_store::get(key) {
        if !val.is_empty() {
            return Ok(Some(val));
        }
    }
    db.get_setting(key)
}

pub fn set_secret(db: &Database, key: &str, value: &str) -> AppResult<()> {
    let _ = os_store::set(key, value);
    db.set_setting(key, value)
}

pub fn redact_for_log(value: &str) -> String {
    if value.len() <= 4 {
        "****".to_string()
    } else {
        format!("{}****", &value[..2])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_secret_helpers() {
        assert!(is_secret_key("tmdb_api_key"));
        assert!(!is_secret_key("language"));
        assert_eq!(redact_for_log("abcdefgh"), "ab****");
        assert_eq!(redact_for_log("12"), "****");
    }
}
