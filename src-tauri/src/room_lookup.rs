//! Optional, read-only discovery for the additional Join by code action.
//! Existing Host/Join and data-plane messages remain unchanged.
use futures_util::{stream, SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::HashSet, time::Duration};
use tokio_tungstenite::{connect_async_tls_with_config, tungstenite::Message};

#[derive(Clone, Debug, Serialize)]
pub struct JoinSettings {
    pub game_key: String,
    pub role: String,
    pub direct_protocol: String,
    pub direct_ports: String,
    pub dedicated: Option<bool>,
    pub network_mode: String,
    pub data_transport: String,
}
#[derive(Clone, Debug, Deserialize)]
pub struct LookupRelay { pub key: String, pub url: String }
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct RoomCandidate {
    pub code: String,
    pub source: String,
    pub app_mode: String,
    pub game_key: String,
    pub game_name: String,
    pub network_mode: String,
    pub data_transport: String,
    pub direct_protocol: String,
    pub direct_ports: String,
    pub dedicated: Option<bool>,
    pub relay_key: String,
    pub relay_url: String,
}
#[derive(Debug, Serialize)]
pub struct LookupResult {
    pub code: String,
    pub rooms: Vec<RoomCandidate>,
    pub warnings: Vec<String>,
}
pub fn normalized_code(code: &str) -> Result<String, String> {
    let code = code.trim().to_ascii_uppercase();
    if (code.len() != 6 && code != "TERRARIA") || !code.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err("Enter a six-character room code or terraria.".into());
    }
    Ok(code)
}
fn text(value: &Value, key: &str, max: usize) -> String {
    value.get(key).and_then(Value::as_str).unwrap_or("").chars()
        .map(|c| if c.is_control() { ' ' } else { c }).take(max).collect::<String>().trim().into()
}
fn web_candidate(code: &str, raw: &str) -> Result<Vec<RoomCandidate>, String> {
    let value: Value = serde_json::from_str(raw).map_err(|e| format!("Web room lookup returned invalid JSON: {e}"))?;
    if value.get("ok").and_then(Value::as_bool) != Some(true) { return Err("Web lobby rejected the room lookup.".into()); }
    if value.get("online").and_then(Value::as_bool) != Some(true) { return Ok(Vec::new()); }
    let room = value.get("room").ok_or("Web lobby returned no room metadata.")?;
    if text(room, "code", 16).to_ascii_uppercase() != code { return Err("Web lobby returned a different room code.".into()); }
    if text(room, "status", 24).eq_ignore_ascii_case("closed") { return Ok(Vec::new()); }
    let key = text(room, "game_key", 80).to_ascii_lowercase();
    if key.is_empty() { return Err("This web room does not advertise its game. Use manual Join room.".into()); }
    Ok(vec![RoomCandidate {
        code: code.into(), source: "web".into(), app_mode: "web".into(), game_key: key,
        game_name: text(room, "title", 80), network_mode: text(room, "mode", 24),
        ..RoomCandidate::default()
    }])
}
async fn relay_candidates(code: String, relay: LookupRelay) -> Result<Vec<RoomCandidate>, String> {
    let query = async {
        let (mut ws, _) = connect_async_tls_with_config(&relay.url, None, true, None).await
            .map_err(|e| format!("{}: room lookup connection failed: {e}", relay.key))?;
        ws.send(Message::Text(serde_json::json!({"type":"lookup-room", "code":code}).to_string().into())).await
            .map_err(|e| format!("{}: room lookup send failed: {e}", relay.key))?;
        while let Some(message) = ws.next().await {
            let message = message.map_err(|e| format!("{}: room lookup failed: {e}", relay.key))?;
            if let Message::Text(raw) = message {
                if raw.len() > 65536 { return Err("Room lookup response exceeds 64 KiB.".into()); }
                let value: Value = serde_json::from_str(&raw).map_err(|e| format!("Invalid relay lookup JSON: {e}"))?;
                match value.get("type").and_then(Value::as_str).unwrap_or("") {
                    "room-lookup" => {
                        if value.get("ok").and_then(Value::as_bool) != Some(true)
                            || value.get("code").and_then(Value::as_str) != Some(code.as_str()) {
                            return Err("Relay rejected the requested room code.".into());
                        }
                        let mut rooms: Vec<RoomCandidate> = serde_json::from_value(value.get("rooms").cloned().ok_or("Relay lookup has no rooms array.")?)
                            .map_err(|e| format!("Invalid relay room metadata: {e}"))?;
                        if rooms.len() > 2 { return Err("Relay returned too many room namespaces.".into()); }
                        for room in &mut rooms {
                            if room.code != code || room.source != "relay" || !matches!(room.app_mode.as_str(), "pcem" | "direct_game")
                                || room.game_key.len() > 80 || room.game_name.len() > 320 || room.direct_ports.len() > 512 {
                                return Err("Relay returned inconsistent room metadata.".into());
                            }
                            room.relay_key = relay.key.clone();room.relay_url = relay.url.clone();
                        }
                        // Dropping this unjoined WebSocket does not change room membership.
                        return Ok(rooms);
                    }
                    "error" => return Err(format!("{}: update pcem-relay for automatic profile selection; manual Join room remains available.", relay.key)),
                    _ => {}
                }
            }
        }
        Err(format!("{}: relay closed before returning room metadata.", relay.key))
    };
    tokio::time::timeout(Duration::from_secs(6), query).await
        .map_err(|_| "Relay room lookup timed out after 6 seconds.".to_string())?
}

#[tauri::command]
pub async fn lookup_room_by_code(room_code: String, relays: Vec<LookupRelay>) -> Result<LookupResult, String> {
    let code = normalized_code(&room_code)?;
    if relays.len() > 16 { return Err("Too many relay nodes for a room lookup.".into()); }
    let mut seen = HashSet::new();
    let mut targets = Vec::new();
    for relay in relays {
        if relay.key.is_empty() || relay.key.len() > 80 || relay.url.len() > 2048
            || !(relay.url.starts_with("wss://") || relay.url.starts_with("ws://")) {
            return Err("Invalid relay node for room lookup.".into());
        }
        if seen.insert(relay.url.clone()) { targets.push(relay); }
    }
    let web_code = code.clone();
    let web = tokio::task::spawn_blocking(move || {
        match crate::room_lookup_http::get_room(&web_code)? {
            Some(raw) => web_candidate(&web_code, &raw), None => Ok(Vec::new()),
        }
    });
    let relay_results = stream::iter(targets.into_iter().map(|node| relay_candidates(code.clone(), node)))
        .buffer_unordered(4).collect::<Vec<_>>().await;
    let mut result = LookupResult { code, rooms: Vec::new(), warnings: Vec::new() };
    match web.await {
        Ok(Ok(rooms)) => result.rooms.extend(rooms),
        Ok(Err(error)) => result.warnings.push(error),
        Err(error) => result.warnings.push(format!("Web room lookup could not finish: {error}")),
    }
    for response in relay_results {
        match response { Ok(rooms) => result.rooms.extend(rooms), Err(error) => result.warnings.push(error) }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lookup_validates_codes_and_does_not_accept_another_room_or_closed_room() {
        assert_eq!(normalized_code(" ab12cd ").unwrap(), "AB12CD");
        for code in ["", "AB12C", "AB12CD7", "AB&2CD", "čB12CD"] { assert!(normalized_code(code).is_err()); }
        let room = r#"{"ok":true,"online":true,"room":{"code":"AB12CD","game_key":"atomic","mode":"portforward","title":"Game","status":"open"}}"#;
        assert_eq!(web_candidate("AB12CD", room).unwrap().len(), 1);
        assert!(web_candidate("EF34GH", room).is_err());
        assert!(web_candidate("AB12CD", &room.replace("\"online\":true", "\"online\":false")).unwrap().is_empty());
        assert!(web_candidate("AB12CD", &room.replace("\"open\"", "\"closed\"")).unwrap().is_empty());
    }
}
