//! Signing in with an OIDC provider (Authentik, Authelia, Keycloak, Pocket ID, …): the authorization code flow with
//! PKCE, state and nonce. The provider's keys and addresses come from its discovery document. An ID token counts only
//! when its signature, issuer, audience, time and nonce are right; the account is then the one that belongs to its
//! issuer and subject (people.rs), never one with a matching name or e-mail.

use crate::people::{now, random, sha};
use base64::{engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD}, Engine};
use ring::signature::{self, RsaPublicKeyComponents, UnparsedPublicKey};
use serde_json::Value;
use std::{
    collections::HashMap,
    io::Read,
    sync::Mutex,
    time::{Duration, Instant},
};

const MINUTES: u64 = 600;
pub const CALLBACK: &str = "/api/v1/oidc/callback";

/// Settings, all from the environment.
pub struct Oidc {
    /// Hitsu's own address, scheme and host, without a slash at the end
    pub url: String,
    issuer: String,
    client: String,
    secret: String,
    /// what the button says: Sign in with <name>
    pub name: String,
    /// people the provider lets in get an account by themselves
    pub signup: bool,
    waiting: Mutex<HashMap<String, Waiting>>,
    provider: Mutex<Known>,
}

/// What a sign-in on its way to the provider and back is for.
#[derive(Clone, PartialEq, Debug)]
pub enum For {
    SignIn,
    Invite(String),
    /// connecting the provider's login to this account
    Link(String),
}
struct Waiting {
    nonce: String,
    verifier: String,
    purpose: For,
    since: Instant,
}

#[derive(Default)]
enum Known {
    #[default]
    Nothing,
    Failed(Instant, String),
    Here(Instant, Provider),
}
#[derive(Clone)]
struct Provider {
    issuer: String,
    authorize: String,
    token: String,
    post_secret: bool,
    userinfo: Option<String>,
    keys_at: String,
    keys: Vec<Value>,
}

/// Who the provider says this is.
pub struct Who {
    pub issuer: String,
    pub subject: String,
    /// a username to start with, for a new account
    pub name: String,
}

/// scheme://host[:port] of an address, lower case.
pub fn origin(url: &str) -> Option<String> {
    let (scheme, rest) = url.trim().split_once("://")?;
    let host = rest.split(['/', '?', '#']).next()?;
    let scheme = scheme.to_ascii_lowercase();
    (matches!(scheme.as_str(), "http" | "https") && !host.is_empty() && !host.contains(['@', ' '])).then(|| format!("{scheme}://{}", host.to_ascii_lowercase()))
}

impl Oidc {
    /// None when nothing about OIDC is set; an error names exactly what is missing or wrong.
    pub fn from(get: impl Fn(&str) -> Option<String>) -> Result<Option<Oidc>, String> {
        let get = |k: &str| get(k).map(|v| v.trim().to_string()).filter(|v| !v.is_empty());
        const ALL: [&str; 3] = ["HITSU_OIDC_ISSUER", "HITSU_OIDC_CLIENT_ID", "HITSU_OIDC_CLIENT_SECRET"];
        if ALL.iter().all(|k| get(k).is_none()) {
            return Ok(None);
        }
        let missing: Vec<&str> = ["HITSU_URL"].iter().chain(&ALL).filter(|k| get(k).is_none()).copied().collect();
        if !missing.is_empty() {
            return Err(format!("Signing in with OIDC is off until {} {} set.", missing.join(", "), if missing.len() == 1 { "is" } else { "are" }));
        }
        let v = |k: &str| get(k).unwrap_or_default();
        let url = origin(&v("HITSU_URL")).ok_or("Signing in with OIDC is off: HITSU_URL isn't an address like https://hitsu.example.com.")?;
        origin(&v("HITSU_OIDC_ISSUER")).ok_or("Signing in with OIDC is off: HITSU_OIDC_ISSUER isn't an address like https://auth.example.com.")?;
        Ok(Some(Oidc {
            url,
            issuer: v("HITSU_OIDC_ISSUER"),
            client: v("HITSU_OIDC_CLIENT_ID"),
            secret: v("HITSU_OIDC_CLIENT_SECRET"),
            name: get("HITSU_OIDC_NAME").unwrap_or_else(|| "OIDC".into()).chars().take(40).collect(),
            signup: on(get("HITSU_OIDC_SIGNUP"), false),
            waiting: Default::default(),
            provider: Default::default(),
        }))
    }

    fn provider(&self) -> Result<Provider, String> {
        let mut known = self.provider.lock().unwrap_or_else(|p| p.into_inner());
        match &*known {
            Known::Here(at, p) if at.elapsed() < Duration::from_secs(3600) => return Ok(p.clone()),
            // many visitors must not wait for a provider that is down, one after the other
            Known::Failed(at, e) if at.elapsed() < Duration::from_secs(15) => return Err(e.clone()),
            _ => {}
        }
        let found = self.discover();
        *known = match &found {
            Ok(p) => Known::Here(Instant::now(), p.clone()),
            Err(e) => Known::Failed(Instant::now(), e.clone()),
        };
        found
    }

    fn discover(&self) -> Result<Provider, String> {
        let at = format!("{}/.well-known/openid-configuration", self.issuer.trim_end_matches('/'));
        let d = answer(agent().get(&at).call(), &at)?;
        let s = |k: &str| d[k].as_str().map(str::to_string).ok_or(format!("{at} has no {k}"));
        let issuer = s("issuer")?;
        if issuer.trim_end_matches('/') != self.issuer.trim_end_matches('/') {
            return Err(format!("the provider calls itself {issuer}, but HITSU_OIDC_ISSUER is {}", self.issuer));
        }
        let ways = d["token_endpoint_auth_methods_supported"].as_array();
        let mut p = Provider {
            issuer,
            authorize: s("authorization_endpoint")?,
            token: s("token_endpoint")?,
            post_secret: ways.is_some_and(|w| !w.iter().any(|x| x == "client_secret_basic") && w.iter().any(|x| x == "client_secret_post")),
            userinfo: s("userinfo_endpoint").ok(),
            keys_at: s("jwks_uri")?,
            keys: Vec::new(),
        };
        p.keys = keys(&p.keys_at)?;
        Ok(p)
    }

    /// → where to send the browser, and the state its cookie has to bring back
    pub fn start(&self, purpose: For) -> Result<(String, String), String> {
        let p = self.provider()?;
        let (state, nonce, verifier) = (random(32), random(32), random(48));
        let mut w = self.waiting.lock().unwrap_or_else(|p| p.into_inner());
        w.retain(|_, x| x.since.elapsed() < Duration::from_secs(MINUTES));
        // somebody who begins thousands mustn't keep the others out: the oldest makes room
        if w.len() >= 5000 {
            if let Some(old) = w.iter().min_by_key(|(_, x)| x.since).map(|(k, _)| k.clone()) {
                w.remove(&old);
            }
        }
        let q = [
            ("response_type", "code"),
            ("client_id", &self.client),
            ("redirect_uri", &format!("{}{CALLBACK}", self.url)),
            ("scope", "openid profile"),
            ("state", &state),
            ("nonce", &nonce),
            ("code_challenge", &sha(&verifier)),
            ("code_challenge_method", "S256"),
        ]
        .map(|(k, v)| format!("{k}={}", encode(v)))
        .join("&");
        w.insert(state.clone(), Waiting { nonce, verifier, purpose, since: Instant::now() });
        Ok((format!("{}{}{q}", p.authorize, if p.authorize.contains('?') { '&' } else { '?' }), state))
    }

    /// The browser is back. Each state works once, and only for the browser that began with it (its cookie).
    pub fn finish(&self, state: &str, cookie: Option<&str>, iss: Option<&str>, code: Option<&str>) -> Result<(Who, For), String> {
        if state.is_empty() || cookie != Some(state) {
            return Err("this browser didn't begin that sign-in, or its cookie is gone".into());
        }
        let w = self.waiting.lock().unwrap_or_else(|p| p.into_inner()).remove(state);
        let w = w.filter(|w| w.since.elapsed() < Duration::from_secs(MINUTES)).ok_or("that sign-in is too old")?;
        let code = code.ok_or("the provider sent no code")?;
        let p = self.provider()?;
        if iss.is_some_and(|i| i != p.issuer) {
            return Err("the answer comes from another provider".into());
        }
        let back = format!("{}{CALLBACK}", self.url);
        let mut form = vec![("grant_type", "authorization_code"), ("code", code), ("redirect_uri", &back), ("code_verifier", &w.verifier)];
        let mut r = agent().post(&p.token);
        if p.post_secret {
            form.extend([("client_id", self.client.as_str()), ("client_secret", self.secret.as_str())]);
        } else {
            r = r.set("Authorization", &format!("Basic {}", STANDARD.encode(format!("{}:{}", encode(&self.client), encode(&self.secret)))));
        }
        let t = answer(r.send_form(&form), &p.token)?;
        let token = t["id_token"].as_str().ok_or("the provider sent no ID token")?;
        let claims = match self.verify(token, &p, &w.nonce) {
            // a key we don't know yet: the provider may have changed its keys
            Err(e) if e.starts_with("no key") => {
                let fresh = Provider { keys: keys(&p.keys_at)?, ..p.clone() };
                let c = self.verify(token, &fresh, &w.nonce)?;
                *self.provider.lock().unwrap_or_else(|p| p.into_inner()) = Known::Here(Instant::now(), fresh);
                c
            }
            r => r?,
        };
        // some providers (Authelia) tell the name only when asked for it; it's only a name, so without one it goes on
        let name = named(&claims).or_else(|| {
            let bearer = format!("Bearer {}", t["access_token"].as_str()?);
            let at = p.userinfo.as_ref()?;
            named(&answer(agent().get(at).set("Authorization", &bearer).call(), at).ok().filter(|u| u["sub"] == claims["sub"])?)
        });
        Ok((Who { issuer: p.issuer, subject: claims["sub"].as_str().unwrap_or("").to_string(), name: name.unwrap_or_else(|| "user".into()) }, w.purpose))
    }

    fn verify(&self, token: &str, p: &Provider, nonce: &str) -> Result<Value, String> {
        let c = signed(token, &p.keys)?;
        let t = now() as f64;
        let time = |k: &str| c[k].as_f64();
        let aud: Vec<&str> = c["aud"].as_array().map_or_else(|| c["aud"].as_str().into_iter().collect(), |a| a.iter().filter_map(Value::as_str).collect());
        let wrong = if c["iss"].as_str() != Some(&p.issuer) {
            "issuer"
        } else if !aud.contains(&self.client.as_str()) || aud.len() > 1 && c["azp"].as_str() != Some(&self.client) || c["azp"].as_str().is_some_and(|a| a != self.client) {
            "audience"
        } else if time("exp").is_none_or(|e| e + 60.0 < t) {
            "time (it has ended; is this computer's clock right?)"
        } else if time("iat").is_none_or(|i| i > t + 60.0) || time("nbf").is_some_and(|n| n > t + 60.0) {
            "time (it is from the future; is this computer's clock right?)"
        } else if c["nonce"].as_str() != Some(nonce) {
            "nonce"
        } else if c["sub"].as_str().is_none_or(|s| s.is_empty() || s.len() > 255) {
            "subject"
        } else {
            return Ok(c);
        };
        Err(format!("the ID token has the wrong {wrong}"))
    }
}

fn named(claims: &Value) -> Option<String> {
    let s = |k: &str| claims[k].as_str().map(|s| s.split('@').next().unwrap_or("").trim()).filter(|s| !s.is_empty()).map(str::to_string);
    s("preferred_username").or_else(|| s("nickname")).or_else(|| s("name"))
}

pub fn on(v: Option<String>, default: bool) -> bool {
    match v.map(|v| v.trim().to_ascii_lowercase()).as_deref() {
        Some("on" | "true" | "yes" | "1") => true,
        Some("off" | "false" | "no" | "0") => false,
        _ => default,
    }
}

/// The token's claims, if one of the provider's keys signed it. Only public-key signatures: "none" and shared secrets
/// (HS256) are never accepted.
fn signed(token: &str, keys: &[Value]) -> Result<Value, String> {
    let bad = || "the ID token can't be read".to_string();
    let parts: Vec<&str> = token.split('.').collect();
    let [head, body, sig] = parts[..] else { return Err(bad()) };
    let part = |s: &str| URL_SAFE_NO_PAD.decode(s).ok().ok_or_else(bad);
    let json = |s: &str| part(s).and_then(|b| serde_json::from_slice::<Value>(&b).map_err(|_| bad()));
    let (h, sig) = (json(head)?, part(sig)?);
    let alg = h["alg"].as_str().unwrap_or("");
    let kty = match alg {
        "RS256" | "RS384" | "RS512" | "PS256" => "RSA",
        "ES256" | "ES384" => "EC",
        "EdDSA" => "OKP",
        "HS256" => return Err("the provider signs with a shared secret (HS256): choose a signing key or certificate for Hitsu there".into()),
        _ => return Err(format!("the ID token is signed with {alg:?}, which Hitsu doesn't take")),
    };
    let mine: Vec<&Value> = keys
        .iter()
        .filter(|k| k["kty"] == kty && k["use"].as_str().is_none_or(|u| u == "sig") && k["alg"].as_str().is_none_or(|a| a == alg) && (h["kid"].is_null() || k["kid"].is_null() || h["kid"] == k["kid"]))
        .collect();
    if mine.is_empty() {
        return Err("no key of the provider fits the ID token".into());
    }
    let said = &token.as_bytes()[..head.len() + 1 + body.len()];
    let fits = |k: &Value| -> Option<()> {
        let b = |n: &str| k[n].as_str().and_then(|s| URL_SAFE_NO_PAD.decode(s.trim_end_matches('=')).ok());
        match kty {
            "RSA" => {
                let how = match alg {
                    "RS256" => &signature::RSA_PKCS1_2048_8192_SHA256,
                    "RS384" => &signature::RSA_PKCS1_2048_8192_SHA384,
                    "RS512" => &signature::RSA_PKCS1_2048_8192_SHA512,
                    _ => &signature::RSA_PSS_2048_8192_SHA256,
                };
                RsaPublicKeyComponents { n: b("n")?, e: b("e")? }.verify(how, said, &sig).ok()
            }
            "EC" => {
                let (how, crv): (&dyn signature::VerificationAlgorithm, _) = if alg == "ES256" { (&signature::ECDSA_P256_SHA256_FIXED, "P-256") } else { (&signature::ECDSA_P384_SHA384_FIXED, "P-384") };
                (k["crv"] == crv).then_some(())?;
                UnparsedPublicKey::new(how, [vec![4], b("x")?, b("y")?].concat()).verify(said, &sig).ok()
            }
            _ => {
                (k["crv"] == "Ed25519").then_some(())?;
                UnparsedPublicKey::new(&signature::ED25519, b("x")?).verify(said, &sig).ok()
            }
        }
    };
    if mine.iter().any(|k| fits(k).is_some()) { json(body) } else { Err("the ID token's signature is wrong".into()) }
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new().redirects(0).timeout(Duration::from_secs(8)).user_agent(concat!("Hitsu/", env!("CARGO_PKG_VERSION"))).build()
}

fn keys(at: &str) -> Result<Vec<Value>, String> {
    Ok(answer(agent().get(at).call(), at)?["keys"].as_array().cloned().unwrap_or_default())
}

/// The JSON a provider sent, or a line for the log. Error answers may name the problem ("invalid_client"); nothing of
/// what was sent to it is repeated.
#[allow(clippy::result_large_err)]
fn answer(r: Result<ureq::Response, ureq::Error>, at: &str) -> Result<Value, String> {
    let (r, fine) = match r {
        Ok(r) if r.status() == 200 => (r, true),
        Ok(r) | Err(ureq::Error::Status(_, r)) => (r, false),
        Err(ureq::Error::Transport(t)) => return Err(format!("{at} can't be reached: {}", t.message().unwrap_or("no answer"))),
    };
    let status = r.status();
    let mut b = Vec::new();
    let _ = r.into_reader().take(1_000_000).read_to_end(&mut b);
    let v = serde_json::from_slice::<Value>(&b);
    match (fine, v) {
        (true, Ok(v)) => Ok(v),
        (true, Err(_)) => Err(format!("{at} doesn't answer with JSON")),
        (false, v) => Err(format!("{at} answers {status} {}", v.ok().and_then(|v| v["error"].as_str().map(|e| e.chars().filter(|c| !c.is_control()).take(80).collect::<String>())).unwrap_or_default())),
    }
}

pub fn encode(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn with(set: &[(&str, &str)]) -> Result<Option<Oidc>, String> {
        Oidc::from(|k| set.iter().find(|s| s.0 == k).map(|s| s.1.to_string()))
    }

    #[test]
    fn settings_that_are_missing_are_named() {
        assert!(with(&[]).unwrap().is_none() && with(&[("HITSU_URL", "https://h.example")]).unwrap().is_none());
        assert_eq!(with(&[("HITSU_OIDC_ISSUER", "https://a.example"), ("HITSU_OIDC_CLIENT_ID", " ")]).err().unwrap(), "Signing in with OIDC is off until HITSU_URL, HITSU_OIDC_CLIENT_ID, HITSU_OIDC_CLIENT_SECRET are set.");
        let all = |url, issuer| with(&[("HITSU_URL", url), ("HITSU_OIDC_ISSUER", issuer), ("HITSU_OIDC_CLIENT_ID", "a"), ("HITSU_OIDC_CLIENT_SECRET", "b")]);
        assert!(all("hitsu.example", "https://a.example").err().unwrap().contains("HITSU_URL"));
        assert!(all("https://h.example", "a.example").err().unwrap().contains("HITSU_OIDC_ISSUER"));
        let o = all("https://H.example/", "https://a.example/x/").unwrap().unwrap();
        assert_eq!((o.url.as_str(), o.signup, o.name.as_str()), ("https://h.example", false, "OIDC"));
    }

    #[test]
    fn unsigned_and_shared_secret_tokens_are_refused() {
        let t = |h: &str| format!("{}.{}.", URL_SAFE_NO_PAD.encode(h), URL_SAFE_NO_PAD.encode("{}"));
        for h in ["{\"alg\":\"none\"}", "{\"alg\":\"HS256\"}", "{}", "x"] {
            assert!(signed(&t(h), &[]).is_err(), "{h}");
        }
        assert!(signed("a.b", &[]).is_err() && signed("", &[]).is_err());
    }
}
