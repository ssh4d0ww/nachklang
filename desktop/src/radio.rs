// Songs that go well after another one. ReccoBeats answers with Spotify ids.
// It does not know every small artist, so Deezer's artist radio helps out; that
// one only has titles, which the web part then looks up on Spotify.
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::facts::{matches, plain, without_guests, Results, API};

#[derive(Serialize, Default)]
pub struct Similar {
    ids: Vec<String>,
    songs: Vec<Song>,
}

#[derive(Serialize)]
pub struct Song {
    title: String,
    artist: String,
}

#[derive(Deserialize)]
struct Recommended {
    #[serde(default)]
    content: Vec<Track>,
}

#[derive(Deserialize)]
struct Track {
    href: Option<String>,
}

#[derive(Deserialize)]
struct Artists {
    #[serde(default)]
    data: Vec<Artist>,
}

#[derive(Deserialize)]
struct Artist {
    id: u64,
    name: String,
}

#[tauri::command(async)]
pub fn similar_songs(id: String, title: String, artist: String, seconds: f64) -> Result<Similar, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).build().into();
    let mut similar = Similar::default();
    let mut problem = None;
    match recommended(&agent, &id) {
        Ok(ids) => similar.ids = ids,
        Err(e) => problem = Some(e.to_string()),
    }
    if similar.ids.len() < 5 {
        match artist_radio(&agent, &title, &artist, seconds) {
            Ok(songs) => similar.songs = songs,
            Err(e) => problem = Some(e.to_string()),
        }
    }
    match problem {
        Some(e) if similar.ids.is_empty() && similar.songs.is_empty() => Err(e),
        _ => Ok(similar),
    }
}

fn recommended(agent: &ureq::Agent, id: &str) -> Result<Vec<String>, ureq::Error> {
    let list: Recommended = agent
        .get("https://api.reccobeats.com/v1/track/recommendation")
        .query("size", "30")
        .query("seeds", id)
        .call()?
        .body_mut()
        .read_json()?;
    Ok(list.content.iter().filter_map(|t| spotify_id(t.href.as_deref()?)).collect())
}

fn artist_radio(agent: &ureq::Agent, title: &str, artist: &str, seconds: f64) -> Result<Vec<Song>, ureq::Error> {
    // many artists share a name, so the song decides which one it is
    let found: Results = agent
        .get(format!("{API}/search"))
        .query("q", format!("{artist} {}", without_guests(title)))
        .query("limit", "25")
        .call()?
        .body_mut()
        .read_json()?;
    let best = matches(&found.data, title, artist, seconds).first().copied();
    let mut who = found.data.iter().find(|h| Some(h.id) == best).map(|h| h.artist.id);
    if who.is_none() {
        let artists: Artists = agent.get(format!("{API}/search/artist")).query("q", artist).query("limit", "5").call()?.body_mut().read_json()?;
        who = artists.data.iter().find(|a| plain(&a.name) == plain(artist)).map(|a| a.id);
    }
    let Some(who) = who else {
        return Ok(vec![]);
    };
    let radio: Results = agent.get(format!("{API}/artist/{who}/radio")).query("limit", "25").call()?.body_mut().read_json()?;
    Ok(radio.data.into_iter().map(|h| Song { title: h.title, artist: h.artist.name }).collect())
}

// "https://open.spotify.com/track/<id>"
fn spotify_id(href: &str) -> Option<String> {
    let id = href.split("/track/").nth(1)?.split(['?', '/']).next()?;
    (id.len() == 22 && id.chars().all(|c| c.is_ascii_alphanumeric())).then(|| id.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_ids_from_links() {
        assert_eq!(spotify_id("https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b?si=x").as_deref(), Some("0VjIjW4GlUZAMYd2vXMi3b"));
        assert_eq!(spotify_id("https://example.com/nothing"), None);
    }
}
