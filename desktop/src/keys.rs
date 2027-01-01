// The media keys of the keyboard (often Fn + F7, F8 and F9), also while another
// window is in front. They end up where the buttons of the tray menu do.
use tauri::{plugin::TauriPlugin, AppHandle, Emitter, Wry};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

const KEYS: [(Code, &str); 3] = [
    (Code::MediaTrackPrevious, "previous"),
    (Code::MediaPlayPause, "toggle"),
    (Code::MediaTrackNext, "next"),
];

fn action(code: Code) -> Option<&'static str> {
    KEYS.iter().find(|(key, _)| *key == code).map(|(_, action)| *action)
}

pub fn plugin() -> TauriPlugin<Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            if let Some(action) = action(shortcut.key) {
                let _ = app.emit("tray", action);
            }
        })
        .build()
}

/// Returns how many of the three keys belong to Nachklang now. Another program
/// may already hold some of them.
#[tauri::command]
pub fn media_keys(app: AppHandle, on: bool) -> usize {
    let shortcuts = app.global_shortcut();
    KEYS.iter()
        .filter(|(code, _)| {
            let key = Shortcut::new(None, *code);
            let held = shortcuts.is_registered(key);
            match (on, held) {
                (true, false) => shortcuts.register(key).is_ok(),
                (false, true) => shortcuts.unregister(key).is_err(),
                _ => held,
            }
        })
        .count()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_key_has_an_action() {
        assert_eq!(action(Code::MediaTrackPrevious), Some("previous"));
        assert_eq!(action(Code::MediaPlayPause), Some("toggle"));
        assert_eq!(action(Code::MediaTrackNext), Some("next"));
        assert_eq!(action(Code::F7), None);
    }
}
