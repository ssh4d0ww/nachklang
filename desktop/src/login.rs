// Spotify login in the system browser (RFC 8252): the app listens on a free
// local port for a moment, Spotify sends the browser back there with a code.
// The code is useless without the PKCE verifier, which stays in the app.
use std::{
    io::{Read, Write},
    net::{Ipv4Addr, TcpListener, TcpStream},
    sync::Mutex,
    time::{Duration, Instant},
};

use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

const AUTHORIZE: &str = "https://accounts.spotify.com/authorize?";
const TIMEOUT: Duration = Duration::from_secs(300);

const PAGE: &str = "<!doctype html><meta charset=utf-8><title>Nachklang</title>\
<style>body{margin:0;height:100vh;display:grid;place-content:center;text-align:center;\
background:#0b0b0d;color:#fff;font:16px system-ui}p{color:#aaa}</style>\
<h1>You can go back to Nachklang</h1><p>This tab is no longer needed.</p>";

#[derive(Default)]
pub struct Login {
    listener: Mutex<Option<TcpListener>>,
    // counts up with every attempt, so an older one stops waiting
    attempt: Mutex<u64>,
}

/// Starts listening and returns the port for the redirect URI.
#[tauri::command]
pub fn login_listen(login: State<'_, Login>) -> Result<u16, String> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    *login.attempt.lock().unwrap() += 1;
    *login.listener.lock().unwrap() = Some(listener);
    Ok(port)
}

/// Opens the login page and returns the query string Spotify sends back.
#[tauri::command(async)]
pub fn login_wait(app: AppHandle, login: State<'_, Login>, url: String) -> Result<String, String> {
    if !url.starts_with(AUTHORIZE) {
        return Err("Not a Spotify login page.".into());
    }
    let listener = login.listener.lock().unwrap().take().ok_or("Login was not started.")?;
    let attempt = *login.attempt.lock().unwrap();
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())?;

    let start = Instant::now();
    while start.elapsed() < TIMEOUT {
        if *login.attempt.lock().unwrap() != attempt {
            return Err("Login was restarted.".into());
        }
        match listener.accept() {
            Ok((stream, _)) => {
                if let Some(query) = answer(stream) {
                    return Ok(query);
                }
            }
            Err(_) => std::thread::sleep(Duration::from_millis(100)),
        }
    }
    Err("Login took too long. Please try again.".into())
}

// Browsers also ask for things like /favicon.ico, those return None.
fn answer(mut stream: TcpStream) -> Option<String> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    let mut buffer = [0u8; 8192];
    let mut length = 0;
    // read until the first line is complete
    while length < buffer.len() && !buffer[..length].contains(&b'\n') {
        match stream.read(&mut buffer[length..]) {
            Ok(0) | Err(_) => break,
            Ok(n) => length += n,
        }
    }
    let query = parse(&String::from_utf8_lossy(&buffer[..length]));
    let (status, body) = if query.is_some() { ("200 OK", PAGE) } else { ("404 Not Found", "") };
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    query
}

fn parse(request: &str) -> Option<String> {
    let path = request.lines().next()?.strip_prefix("GET ")?.split(' ').next()?;
    let query = path.strip_prefix("/?")?;
    let known = query.split('&').any(|p| p.starts_with("code=") || p.starts_with("error="));
    known.then(|| query.to_string())
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn reads_the_query() {
        assert_eq!(parse("GET /?code=abc&state=x HTTP/1.1\r\n").as_deref(), Some("code=abc&state=x"));
        assert_eq!(parse("GET /?error=access_denied&state=x HTTP/1.1").as_deref(), Some("error=access_denied&state=x"));
    }

    #[test]
    fn ignores_everything_else() {
        assert_eq!(parse("GET /favicon.ico HTTP/1.1"), None);
        assert_eq!(parse("GET /?foo=1 HTTP/1.1"), None);
        assert_eq!(parse("POST /?code=abc HTTP/1.1"), None);
        assert_eq!(parse(""), None);
    }
}
