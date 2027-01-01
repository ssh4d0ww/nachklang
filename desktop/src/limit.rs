// How long Spotify wants the app to wait after "too many requests". The answer
// says so in a header that a web page cannot always read.
use std::time::Duration;

use serde::{Deserialize, Serialize};

#[derive(Serialize, Debug, PartialEq)]
pub struct Limit {
    status: u16,
    retry_after: Option<u64>,
    reason: Option<String>,
}

#[derive(Deserialize)]
struct Body {
    error: Detail,
}

#[derive(Deserialize)]
struct Detail {
    reason: Option<String>,
}

// only questions, no commands
fn address(path: &str) -> String {
    let plain = !path.contains("..") && path.chars().all(|c| c.is_ascii_alphanumeric() || "/-_".contains(c));
    let known = ["/me", "/search", "/playlists/", "/artists/", "/albums/", "/tracks/", "/shows/"].iter().any(|p| path.starts_with(p));
    let command = ["play", "pause", "next", "previous", "seek", "volume", "shuffle", "repeat"].iter().any(|c| path == format!("/me/player/{c}"));
    let path = if plain && known && !command { path } else { "/me/player" };
    format!("https://api.spotify.com/v1{path}")
}

fn answer(status: u16, header: Option<&str>, body: &str) -> Limit {
    Limit {
        status,
        retry_after: header.and_then(|h| h.trim().parse().ok()),
        reason: serde_json::from_str::<Body>(body).ok().and_then(|b| b.error.reason),
    }
}

#[tauri::command(async)]
pub fn ask_limit(token: String, path: String) -> Result<Limit, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).http_status_as_error(false).build().into();
    let mut r = agent.get(address(&path)).header("Authorization", format!("Bearer {token}")).call().map_err(|e| e.to_string())?;
    let status = r.status().as_u16();
    let header = r.headers().get("retry-after").and_then(|h| h.to_str().ok()).map(str::to_owned);
    let body = if status == 429 { r.body_mut().read_to_string().unwrap_or_default() } else { String::new() };
    Ok(answer(status, header.as_deref(), &body))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_spotify_says() {
        let quota = r#"{"error":{"status":429,"message":"Too many requests","reason":"QUOTA_EXCEEDED"}}"#;
        assert_eq!(answer(429, Some("68167"), quota), Limit { status: 429, retry_after: Some(68167), reason: Some("QUOTA_EXCEEDED".into()) });
        assert_eq!(answer(429, None, "nothing useful"), Limit { status: 429, retry_after: None, reason: None });
    }

    #[test]
    fn never_sends_commands_or_strange_addresses() {
        assert_eq!(address("/me/player/next"), "https://api.spotify.com/v1/me/player");
        assert_eq!(address("/../secret"), "https://api.spotify.com/v1/me/player");
        assert_eq!(address("/me/player/queue"), "https://api.spotify.com/v1/me/player/queue");
    }
}
