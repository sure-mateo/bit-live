use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use std::sync::Mutex;

pub struct DiscordService {
    client: Mutex<Option<DiscordIpcClient>>,
    client_id: String,
}

impl DiscordService {
    pub fn new(client_id: impl Into<String>) -> Self {
        Self {
            client: Mutex::new(None),
            client_id: client_id.into(),
        }
    }

    pub fn set_client_id(&self, new_id: impl Into<String>) {
        // Reconnect cleanly on next activity update with new Discord App ID
        self.clear();
        let _ = new_id.into();
    }

    pub fn set_activity_with_id(&self, client_id: &str, details: &str, state: &str) -> Result<(), String> {
        let mut guard = self.client.lock().map_err(|e| e.to_string())?;
        let active_id = if client_id.trim().is_empty() {
            self.client_id.as_str()
        } else {
            client_id.trim()
        };
        if guard.is_none() {
            let mut c = DiscordIpcClient::new(active_id).map_err(|e| e.to_string())?;
            c.connect().map_err(|e| format!("Discord not available: {}", e))?;
            *guard = Some(c);
        }
        if let Some(ref mut c) = *guard {
            let payload = activity::Activity::new()
                .details(details)
                .state(state)
                .assets(activity::Assets::new().large_text("BIT LIVE"));
            if let Err(e) = c.set_activity(payload) {
                *guard = None;
                return Err(format!("Discord update failed: {}", e));
            }
        }
        Ok(())
    }

    pub fn set_activity(&self, details: &str, state: &str) -> Result<(), String> {
        self.set_activity_with_id(&self.client_id, details, state)
    }

    pub fn clear(&self) {
        if let Ok(mut guard) = self.client.lock() {
            if let Some(ref mut c) = *guard {
                let _ = c.clear_activity();
                let _ = c.close();
            }
            *guard = None;
        }
    }
}
