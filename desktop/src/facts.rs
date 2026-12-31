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
        .query("q", format!("{artist} {}", without_guests(&title)))
        .query("limit", "25")
        .call()
        .and_then(|mut r| r.body_mut().read_json())
        .map_err(|e| e.to_string())?;
    // the same recording is often listed several times and not every entry has
    // a tempo, so look at a few of them
    let mut facts: Option<Facts> = None;
    for id in matches(&results.data, &title, &artist, seconds).into_iter().take(5) {
        let detail: Detail = agent
            .get(format!("{API}/track/{id}"))
            .call()
            .and_then(|mut r| r.body_mut().read_json())
            .map_err(|e| e.to_string())?;
        let found = facts.get_or_insert(Facts { bpm: None, loudness: None });
        found.bpm = found.bpm.or(detail.bpm.filter(|b| (40.0..=260.0).contains(b)));
        found.loudness = found.loudness.or(detail.gain.filter(|g| (-40.0..0.0).contains(g)));
        if found.bpm.is_some() && found.loudness.is_some() {
            break;
        }
    }
    Ok(facts)
}

// Guests are written differently everywhere: "Song (feat. X)", "Song [with X]"
fn without_guests(title: &str) -> String {
    let lower = title.to_lowercase();
    // lowercasing can change the length of rare letters, then keep the title
    if lower.len() != title.len() {
        return title.into();
    }
    let start = ["(feat", "[feat", "(ft.", "[ft.", "(with ", "[with ", " feat. ", " ft. "].iter().filter_map(|m| lower.find(m)).min();
    let Some(start) = start.filter(|s| *s > 0 && title.is_char_boundary(*s)) else {
        return title.into();
    };
    // keep what follows the bracket, e.g. "- Slowed"
    let rest = match lower.as_bytes()[start] {
        b'(' | b'[' => title.get(start..).and_then(|t| t.find([')', ']']).map(|end| &t[end + 1..])).unwrap_or(""),
        _ => "",
    };
    format!("{}{}", &title[..start], rest)
}

// "BLUFF - Slowed" and "Bluff (slowed)" are the same title
fn plain(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

// Slowed and sped-up versions have the same name parts but another tempo, so
// title, artist and length all have to fit.
fn matches(hits: &[Hit], title: &str, artist: &str, seconds: f64) -> Vec<u64> {
    let (title, artist) = (plain(&without_guests(title)), plain(artist));
    hits.iter()
        .filter(|h| plain(&without_guests(&h.title)) == title && (h.duration - seconds).abs() <= 3.0)
        .filter(|h| {
            let a = plain(&h.artist.name);
            !a.is_empty() && (a.contains(&artist) || artist.contains(&a))
        })
        .map(|h| h.id)
        .collect()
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
        assert_eq!(matches(&hits, "BLUFF - Slowed", "DJ Javi26", 120.0), [2]);
    }

    #[test]
    fn rejects_other_tracks() {
        let hits = [hit(1, "Bluff", "Somebody", 120.0), hit(2, "Bluff", "DJ Javi26", 150.0)];
        assert!(matches(&hits, "Bluff", "DJ Javi26", 120.0).is_empty());
    }

    #[test]
    fn ignores_guests() {
        let hits = [hit(1, "Money Remix", "Amaarae", 208.0), hit(2, "Money Remix [feat. X]", "Amaarae", 209.0)];
        assert_eq!(matches(&hits, "Money Remix (feat. X and Y)", "Amaarae", 208.0), [1, 2]);
        assert_eq!(without_guests("Money (feat. X) - Slowed"), "Money  - Slowed");
        assert_eq!(without_guests("Dancing With Myself"), "Dancing With Myself");
    }
}
