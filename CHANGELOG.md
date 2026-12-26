# Changelog

Hitsu, the self-hosted server for Hakobune. Its own version numbers, `0.x.y` like Hakobune's; each release names the
Hakobune version it serves. `0.x.y` through pre-alpha and beta, `1.0.0` when it's ready for everyone: the middle number goes
up for something new or changed, the last for fixes and packaging.

## Unreleased

## 0.3.1 pre-alpha (2026-12-26)

Serves Hakobune 0.18.0. A security fix: please update.

### Fixed
- **Anybody who could reach Hitsu could stop it**, without signing in: one request that claimed to be enormous ended the whole
  server. It's refused now and nothing else happens.
- Clients that send only part of a request, or never take the answer, no longer keep everybody else waiting. A connection
  nothing moves on is closed.
- A full disk no longer keeps people from opening their library.

## 0.3.0 pre-alpha (2026-12-24)

Serves Hakobune 0.18.0. The desktop app has to be updated to 0.18.0 as well: older versions can't sign in.

### Added
- **Accounts.** Everything needs a login. After the update, open Hitsu and make the first account: it's the admin, and
  gets the library that is there. Each account has a library of its own.
- **People** (Settings): an admin adds someone and sends an invite link, where they choose a password.
- **Signing in with OIDC** (Authentik, Authelia, Keycloak, Pocket ID and others), next to passwords or in place of them.
- **Account** (Settings): password, signed-in browsers and desktop apps, and tokens for scripts and other apps.
- `hitsu reset-password <name>` on the server, for a forgotten password.
- Settings: `HITSU_URL`, `HITSU_PROXIES`, `HITSU_OIDC_…`, `HITSU_PASSWORDS`.

## 0.2.0 pre-alpha (2026-12-23)

Serves Hakobune 0.17.0.

### Fixed
- A page could stay blank or half loaded, most often on the first visit: connections that arrived at the same moment could
  leave one waiting until another closed. The cause was in tiny_http, which is now included with that corrected.

### Added
- The Hakobune desktop app can connect (Settings, Library), from the version that comes with this one: it keeps a full
  copy and sends its changes when the server can be reached.
- A welcome page on a server without a library: theme, bringing in a collection, and how other devices get here.
- Changes from two devices are combined, title by title and field by field, instead of one save replacing the other.
  When both changed the same thing, the later one stays and the other version is kept in Backups.
- An open page shows changes from other devices within half a minute.
- API: `GET /api/v1/library/seen`, `GET /api/v1/covers`, and a save made from an outdated copy is answered with `409` and the current library.

### Changed
- A page that was open since before this version can't save over newer changes any more: it asks to be reloaded.

## 0.1.1 pre-alpha (2026-12-22)

Serves Hakobune 0.16.1. Please update: it closes a security hole.

### Fixed
- Security: the picture look-up could be made to ask any https server, by an address like
  `https://other.example?x=.archive.org`. Now only the look-up services themselves are reachable, as intended.
- From Hakobune: a small 0 no longer shows at the bottom of covers without scores.

### Changed
- The page opens faster: its files go out compressed (about a third of the size) and aren't sent again until they change.

## 0.1.0 pre-alpha (2026-12-22)

Serves Hakobune 0.16.0.

### Added
- One program that keeps a library in a data folder (the desktop app's library.json, covers and Backups) and serves
  the Hakobune interface to browsers, with an API under `/api/v1` (docs/api.md).
- Its own icon in the browser tab and on a phone's home screen.
- Docker image `ghcr.io/typezangetsu/hitsu` for Intel/AMD and ARM (Alpine, about 20 MB, runs as user 1000) and a compose
  example.
- Answers only to IP addresses, localhost and the names in `HITSU_HOSTS`; changes need the `X-Hitsu` header.
- One library, no sign-in: home network only, or behind a login.
