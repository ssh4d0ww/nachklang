// Questions to ReccoBeats, a free music database that knows Spotify's track
// ids: tempo and loudness of tracks, and songs that go well together. Only the
// ids are sent.
use std::time::Duration;

use serde::{de::DeserializeOwned, Deserialize, Serialize};

const API: &str = "https://api.reccobeats.com/v1";
const MAX_IDS: usize = 8;

#[derive(Serialize, Debug, PartialEq, Clone, Default)]
pub struct Facts {
    bpm: Option<f64>,
    /// loudness in dB, about the same scale as LUFS
    loudness: Option<f64>,
    /// 0 is C, 1 is C sharp and so on
    key: Option<i32>,
    /// 1 is major, 0 is minor
    mode: Option<i32>,
    /// energy, danceability, acousticness, instrumentalness, valence: 0 to 1
    sound: Option<[f64; 5]>,
}

#[derive(Deserialize)]
struct List<T> {
    #[serde(default = "Vec::new")]
    content: Vec<T>,
}

#[derive(Deserialize, Default)]
struct Feature {
    tempo: Option<f64>,
    loudness: Option<f64>,
    key: Option<i32>,
    mode: Option<i32>,
    energy: Option<f64>,
    danceability: Option<f64>,
    acousticness: Option<f64>,
    instrumentalness: Option<f64>,
    valence: Option<f64>,
}

#[derive(Deserialize)]
struct Track {
    href: Option<String>,
}

fn ask<T: DeserializeOwned>(path: &str, query: &[(&str, &str)]) -> Result<Vec<T>, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).build().into();
    let answer = agent.get(format!("{API}{path}")).query_pairs(query.iter().copied()).call();
    match answer {
        Ok(mut r) => r.body_mut().read_json::<List<T>>().map(|l| l.content).map_err(|e| e.to_string()),
        // it does not know this track
        Err(ureq::Error::StatusCode(400 | 404)) => Ok(vec![]),
        Err(e) => Err(e.to_string()),
    }
}

// the same question for several ids at once, answers in the same order
fn ask_each<T: Send, F: Fn(&str) -> Result<T, String> + Sync>(ids: &[String], question: F) -> Vec<Result<T, String>> {
    std::thread::scope(|s| {
        let jobs: Vec<_> = ids.iter().map(|id| s.spawn(|| question(id))).collect();
        jobs.into_iter().map(|j| j.join().unwrap_or_else(|_| Err("failed".into()))).collect()
    })
}

// fails only if there was no answer at all, so that the app asks again later
fn or_error<T: Default>(answers: Vec<Result<T, String>>) -> Result<Vec<T>, String> {
    if let Some(Err(e)) = answers.first() {
        if answers.iter().all(Result::is_err) {
            return Err(e.clone());
        }
    }
    Ok(answers.into_iter().map(Result::unwrap_or_default).collect())
}

fn sound(f: &Feature) -> Option<[f64; 5]> {
    Some([f.energy?, f.danceability?, f.acousticness?, f.instrumentalness?, f.valence?])
}

fn facts(f: &Feature) -> Facts {
    Facts { bpm: f.tempo.filter(|b| (40.0..=260.0).contains(b)), loudness: f.loudness.filter(|l| (-40.0..0.0).contains(l)), key: f.key.filter(|k| (0..12).contains(k)), mode: f.mode, sound: sound(f) }
}

/// One answer per id; unknown values are null.
#[tauri::command(async)]
pub fn track_facts(ids: Vec<String>) -> Result<Vec<Facts>, String> {
    let ids = &ids[..ids.len().min(MAX_IDS)];
    or_error(ask_each(ids, |id| Ok(ask::<Feature>("/audio-features", &[("ids", id)])?.first().map(facts).unwrap_or_default())))
}

/// Spotify ids of songs that go well with these ones. Can be empty.
#[tauri::command(async)]
pub fn similar_songs(seeds: Vec<String>) -> Result<Vec<String>, String> {
    let seeds = &seeds[..seeds.len().min(5)];
    let lists = or_error(ask_each(seeds, |id| {
        let tracks: Vec<Track> = ask("/track/recommendation", &[("size", "30"), ("seeds", id)])?;
        Ok(tracks.iter().filter_map(|t| spotify_id(t.href.as_deref()?)).collect::<Vec<_>>())
    }))?;
    Ok(take_turns(lists, 40))
}

fn take_turns(lists: Vec<Vec<String>>, max: usize) -> Vec<String> {
    let mut all: Vec<String> = vec![];
    for i in 0..lists.iter().map(Vec::len).max().unwrap_or(0) {
        for id in lists.iter().filter_map(|l| l.get(i)) {
            if all.len() < max && !all.contains(id) {
                all.push(id.clone());
            }
        }
    }
    all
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

    #[test]
    fn mixes_the_lists() {
        let l = |s: &str| s.split(' ').map(String::from).collect::<Vec<_>>();
        assert_eq!(take_turns(vec![l("a b c"), l("x a")], 9), l("a x b c"));
    }

    #[test]
    fn drops_impossible_values() {
        assert_eq!(facts(&Feature { tempo: Some(0.0), loudness: Some(-7.5), key: Some(-1), mode: Some(1), ..Default::default() }), Facts { bpm: None, loudness: Some(-7.5), key: None, mode: Some(1), sound: None });
    }

    #[test]
    fn one_answer_is_enough() {
        assert_eq!(or_error(vec![Err("offline".to_string()), Ok(1)]), Ok(vec![0, 1]));
        assert_eq!(or_error::<i32>(vec![Err("offline".into())]), Err("offline".into()));
    }
}
