// Name and cover of something behind a Spotify link, from Spotify's public
// link preview (oEmbed). Browsers may not ask it from another address.
use std::time::Duration;

use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct Preview {
    title: String,
    thumbnail_url: Option<String>,
}

#[derive(Serialize)]
pub struct Card {
    title: String,
    image: Option<String>,
}

fn address(kind: &str, id: &str) -> Option<String> {
    let known = ["playlist", "album", "artist", "track", "show", "episode"].contains(&kind);
    let valid = id.len() == 22 && id.chars().all(|c| c.is_ascii_alphanumeric());
    (known && valid).then(|| format!("https://open.spotify.com/{kind}/{id}"))
}

/// null if there is nothing behind the link or Spotify does not tell.
#[tauri::command(async)]
pub fn link_card(kind: String, id: String) -> Result<Option<Card>, String> {
    let Some(url) = address(&kind, &id) else { return Ok(None) };
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).build().into();
    match agent.get("https://open.spotify.com/oembed").query("url", &url).call() {
        Ok(mut r) => r.body_mut().read_json::<Preview>().map(|p| Some(Card { title: p.title, image: p.thumbnail_url })).map_err(|e| e.to_string()),
        Err(ureq::Error::StatusCode(400..=404)) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::address;

    #[test]
    fn only_asks_for_real_links() {
        assert_eq!(address("playlist", "37i9dQZF1DXcBWIGoYBM5M").as_deref(), Some("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"));
        assert_eq!(address("playlist", "../../../etc"), None);
        assert_eq!(address("user", "37i9dQZF1DXcBWIGoYBM5M"), None);
    }
}
