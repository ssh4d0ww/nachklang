// Tempo and loudness of a track. Spotify does not share them with small apps
// and forbids analyzing its audio, so we ask two public databases: ReccoBeats
// knows Spotify's track ids, Deezer's catalog fills the gaps. Only the id, the
// title and the artist are sent.
use std::time::Duration;

use serde::{Deserialize, Serialize};

pub(crate) const API: &str = "https://api.deezer.com";

#[derive(Serialize, Debug, PartialEq)]
pub struct Facts {
    pub bpm: Option<f64>,
    /// loudness in dB, about the same scale as LUFS
    pub loudness: Option<f64>,
}

#[derive(Deserialize)]
pub(crate) struct Results {
    #[serde(default)]
    pub(crate) data: Vec<Hit>,
}

#[derive(Deserialize)]
pub(crate) struct Hit {
    pub(crate) id: u64,
    pub(crate) title: String,
    duration: f64,
    pub(crate) artist: Artist,
}

#[derive(Deserialize)]
pub(crate) struct Artist {
    #[serde(default)]
    pub(crate) id: u64,
    pub(crate) name: String,
}

#[derive(Deserialize)]
struct Detail {
    bpm: Option<f64>,
    gain: Option<f64>,
}

impl Facts {
    fn new(bpm: Option<f64>, loudness: Option<f64>) -> Self {
        Facts { bpm: bpm.filter(|b| (40.0..=260.0).contains(b)), loudness: loudness.filter(|l| (-40.0..0.0).contains(l)) }
    }

    fn complete(&self) -> bool {
        self.bpm.is_some() && self.loudness.is_some()
    }

    fn fill(&mut self, other: Facts) {
        self.bpm = self.bpm.or(other.bpm);
        self.loudness = self.loudness.or(other.loudness);
    }
}

/// Unknown values are null. Only fails if nothing was found and a database
/// could not be reached, so that the app asks again next time.
#[tauri::command(async)]
pub fn track_facts(id: String, title: String, artist: String, seconds: f64) -> Result<Facts, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).build().into();
    let mut facts = Facts::new(None, None);
    let mut problem = None;
    match from_reccobeats(&agent, &id) {
        Ok(found) => facts.fill(found),
        Err(e) => problem = Some(e.to_string()),
    }
    if !facts.complete() {
        match from_deezer(&agent, &title, &artist, seconds) {
            Ok(found) => facts.fill(found),
            Err(e) => problem = Some(e.to_string()),
        }
    }
    match problem {
        Some(e) if facts.bpm.is_none() => Err(e),
        _ => Ok(facts),
    }
}

#[derive(Deserialize)]
struct Features {
    #[serde(default)]
    content: Vec<Feature>,
}

#[derive(Deserialize)]
struct Feature {
    tempo: Option<f64>,
    loudness: Option<f64>,
}

fn from_reccobeats(agent: &ureq::Agent, id: &str) -> Result<Facts, ureq::Error> {
    let features: Features = agent.get("https://api.reccobeats.com/v1/audio-features").query("ids", id).call()?.body_mut().read_json()?;
    let first = features.content.into_iter().next();
    Ok(first.map_or(Facts::new(None, None), |f| Facts::new(f.tempo, f.loudness)))
}

fn from_deezer(agent: &ureq::Agent, title: &str, artist: &str, seconds: f64) -> Result<Facts, ureq::Error> {
    let results: Results = agent
        .get(format!("{API}/search"))
        .query("q", format!("{artist} {}", without_guests(title)))
        .query("limit", "25")
        .call()?
        .body_mut()
        .read_json()?;
    // the same recording is often listed several times and not every entry has
    // a tempo, so look at a few of them
    let mut facts = Facts::new(None, None);
    for id in matches(&results.data, title, artist, seconds).into_iter().take(5) {
        let detail: Detail = agent.get(format!("{API}/track/{id}")).call()?.body_mut().read_json()?;
        facts.fill(Facts::new(detail.bpm, detail.gain));
        if facts.complete() {
            break;
        }
    }
    Ok(facts)
}

// Guests are written differently everywhere: "Song (feat. X)", "Song [with X]"
pub(crate) fn without_guests(title: &str) -> String {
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
pub(crate) fn plain(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

// Slowed and sped-up versions have the same name parts but another tempo, so
// title, artist and length all have to fit.
pub(crate) fn matches(hits: &[Hit], title: &str, artist: &str, seconds: f64) -> Vec<u64> {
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
        Hit { id, title: title.into(), duration, artist: Artist { id: 0, name: artist.into() } }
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
