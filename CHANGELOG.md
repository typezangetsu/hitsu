# Changelog

Hitsu, the self-hosted server for Hakobune. Its own version numbers, `0.x.y` like Hakobune's; each release names the
Hakobune version it serves. `0.x.y` through pre-alpha and beta, `1.0.0` when it's ready for everyone: the middle number goes
up for something new or changed, the last for fixes and packaging.

## 0.1.0 pre-alpha (unreleased)

Serves Hakobune 0.15.0 plus the shared core (Hakobune commit b5eadb9).

### Added
- One program that keeps a library in a data folder (the desktop app's library.json, covers and Backups) and serves
  the Hakobune interface to browsers, with an API under `/api/v1` (docs/api.md).
- Its own icon in the browser tab and on a phone's home screen.
- Docker image (Alpine, about 20 MB, runs as user 1000) and a compose example.
- Answers only to IP addresses, localhost and the names in `HITSU_HOSTS`; changes need the `X-Hitsu` header.
- One library, no sign-in: home network only, or behind a login.
