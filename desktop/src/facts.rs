// Tempo and loudness of a track. Spotify does not share them with small apps
// and forbids analyzing its audio, so we ask Deezer's public catalog. Only the
// title and artist are sent.
use std::time::Duration;

use serde::{Deserialize, Serialize};

const API: &str = "https://api.deezer.com";

#[derive(Serialize, Debug, PartialEq)]
pub struct Facts {
    pub bpm: Option<f64>,
    /// loudness in dB, about the same scale as LUFS
    pub loudness: Option<f64>,
}

#[derive(Deserialize)]
struct Results {
    #[serde(default)]
    data: Vec<Hit>,
}

#[derive(Deserialize)]
struct Hit {
    id: u64,
    title: String,
    duration: f64,
    artist: Artist,
}

#[derive(Deserialize)]
struct Artist {
    name: String,
}

#[derive(Deserialize)]
struct Detail {
    bpm: Option<f64>,
    gain: Option<f64>,
}

/// Returns null if the track is not in the catalog.
#[tauri::command(async)]
pub fn track_facts(title: String, artist: String, seconds: f64) -> Result<Option<Facts>, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).build().into();
    let results: Results = agent
        .get(format!("{API}/search"))
        .query("q", format!("{artist} {title}"))
        .query("limit", "15")
        .call()
        .and_then(|mut r| r.body_mut().read_json())
        .map_err(|e| e.to_string())?;
    let Some(id) = pick(&results.data, &title, &artist, seconds) else {
        return Ok(None);
    };
    let detail: Detail = agent
        .get(format!("{API}/track/{id}"))
        .call()
        .and_then(|mut r| r.body_mut().read_json())
        .map_err(|e| e.to_string())?;
    Ok(Some(Facts {
        bpm: detail.bpm.filter(|b| (40.0..=260.0).contains(b)),
        loudness: detail.gain.filter(|g| (-40.0..0.0).contains(g)),
    }))
}

// "BLUFF - Slowed" and "Bluff (slowed)" are the same title
fn plain(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

// Slowed and sped-up versions have the same name parts but another tempo, so
// title, artist and length all have to fit.
fn pick(hits: &[Hit], title: &str, artist: &str, seconds: f64) -> Option<u64> {
    let (title, artist) = (plain(title), plain(artist));
    hits.iter()
        .filter(|h| plain(&h.title) == title && (h.duration - seconds).abs() <= 3.0)
        .find(|h| {
            let a = plain(&h.artist.name);
            !a.is_empty() && (a.contains(&artist) || artist.contains(&a))
        })
        .map(|h| h.id)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hit(id: u64, title: &str, artist: &str, duration: f64) -> Hit {
        Hit { id, title: title.into(), duration, artist: Artist { name: artist.into() } }
    }

    #[test]
    fn finds_the_same_version() {
        let hits = [hit(1, "Bluff", "DJ Javi26", 98.0), hit(2, "Bluff (Slowed)", "Dj Javi26", 121.0)];
        assert_eq!(pick(&hits, "BLUFF - Slowed", "DJ Javi26", 120.0), Some(2));
    }

    #[test]
    fn rejects_other_tracks() {
        let hits = [hit(1, "Bluff", "Somebody", 120.0), hit(2, "Bluff", "DJ Javi26", 150.0)];
        assert_eq!(pick(&hits, "Bluff", "DJ Javi26", 120.0), None);
    }
}
