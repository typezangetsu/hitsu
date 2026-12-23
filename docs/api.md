# Hitsu API (v1)

What Hitsu answers under `/api/v1`. The Hakobune interface uses exactly this, nothing hidden. **It isn't stable yet:**
it may still change while Hitsu is in pre-alpha.

## Rules

- Every request that changes something (`PUT`, `POST`, `DELETE`) needs the header `X-Hitsu: 1`; without it the answer
  is `403`. A plain form or another website's page can't send that header without asking first, and Hitsu never agrees.
- Requests by a name Hitsu wasn't told about (`HITSU_HOSTS`) get `421`.
- Errors come back as a plain sentence with a `4xx` or `5xx` status.
- Everything needs a login, or the answer is `401`. Only `GET info` and signing in work without one.
- Wrong passwords have to wait after a few tries: `429` with `Retry-After`.

## Signing in

**A script or another app** uses a token, made under Settings, Account: `Authorization: Bearer hitsu_…`. It opens the library
of the person who made it, and nothing about accounts (`403`).

```sh
curl -H "Authorization: Bearer hitsu_…" http://192.168.1.10:8550/api/v1/library
```

**A browser** has a cookie, `hitsu` (`__Host-hitsu` over HTTPS), which ends after 30 days without a visit.

| Request | Answer |
|---|---|
| `GET /api/v1/session` | `{"first":…,"person":…,"passwords":…,"url":…,"oidc":…}`: `first` is true while there are no accounts; `person` is `{"id","name","admin"}` or null. |
| `POST /api/v1/session` | Body `{"name","password"}`. `204` with the cookie. |
| `DELETE /api/v1/session` | Signs out: this browser, or the token that was sent. |
| `POST /api/v1/session/first` | Body `{"name","password"}`. Makes the first account, once. |
| `POST /api/v1/session/invite` | Body `{"code"}`: `{"name","new"}`, whose invite it is. With `password` too: uses it and signs in. |
| `POST /api/v1/oidc/start` | Body `{}`, `{"for":"invite","code"}` or `{"for":"link","password"}`. `{"url"}`: where the browser goes. It comes back to `GET /api/v1/oidc/callback`. |

**An app on the same computer** can sign in through the browser, as the desktop app does (`core/src/signin.rs` in Hakobune). It
listens on `127.0.0.1`, and opens `<hitsu>/#app=<port>.<challenge>.<state>.<name>`: the challenge is the SHA-256 of a random
secret, base64url without padding (PKCE, S256); the state is random, 16 to 64 characters; the name is the computer's, percent-encoded
and without dots. After Allow the browser opens `http://127.0.0.1:<port>/?state=…&code=…`, or `error=cancelled` in place of the code. The app checks the state and sends
`POST /api/v1/session/app` with `{"code","verifier"}` within two minutes; the answer is `{"token","person"}`.

A page or app that holds one person's library sends that person's id as `X-Hitsu-Person`. When somebody else is signed in, the
answer is `401` and nothing is saved.

## Account and people

Only with the cookie. People is for admins.

| Request | Answer |
|---|---|
| `GET /api/v1/account` | Name, whether there's a password and an OIDC login, signed-in browsers and tokens. |
| `PUT /api/v1/account/password` | Body `{"old","new"}`. Signs the other browsers and desktop apps out. |
| `DELETE /api/v1/account/oidc` | Disconnects the OIDC login. |
| `POST /api/v1/account/tokens` | Body `{"name"}`. `{"token"}`, shown only this once. |
| `POST /api/v1/account/apps` | Body `{"challenge","name"}`. `{"code"}`: Allow was pressed for an app. |
| `DELETE /api/v1/account/devices/<id>` | Signs a browser, app or token out. |
| `GET /api/v1/people` | Everybody: id, name, admin, whether they have signed in yet. |
| `POST /api/v1/people` | Body `{"name","admin"}`. `{"id","code"}`; the invite link is `<hitsu>/#invite=<code>`. |
| `POST /api/v1/people/<id>/invite` | `{"code"}`: a new link. The old one ends. |
| `PUT /api/v1/people/<id>` | Body `{"admin":true}` or `false`. |
| `DELETE /api/v1/people/<id>` | Removes the account and keeps its library on the server. |

## Library

| Request | Answer |
|---|---|
| `GET /api/v1/info` | `{"app":"Hitsu","version":"0.1.0","hakobune":"0.15.0","logins":true}`: Hitsu's version and the Hakobune version it serves; signed in also `data`, the folder of this library. |
| `GET /api/v1/library` | `204` when there's no library yet, else `{"text":…,"note":…,"seen":…}`: `text` is library.json as text; `note` is empty, or says why an earlier version was opened (library.json was damaged); `seen` is the library's fingerprint. |
| `PUT /api/v1/library` | Body: the library as JSON (an object, up to 64 MB). Headers: `X-Hitsu-Seen` (the `seen` you last got), `X-Hitsu-Date` (today, `YYYY-MM-DD`, for the daily backup), `X-Hitsu-Merge: 1` (you can combine, see below) and `X-Hitsu-Keep: 1` (keep the version this save replaces in Backups). Answer: `{"other":…,"seen":…}`; `other` is empty, or names the kept version. |
| `GET /api/v1/library/seen` | `{"seen":…}`, or `204` when there's no library yet: a quick way to ask whether anything changed. |

When the library changed since your `seen`, nothing is saved and the answer is `409`: with `X-Hitsu-Merge: 1` it holds
the library as it is now, in the form `GET /api/v1/library` gives it, else a sentence. Combine it with yours, starting
from the version both came from, and send the result with the new `seen`. Hakobune's rules are in `ui/merge.js`; send
`X-Hitsu-Keep: 1` when your version replaces something the other side had changed too.

The library's format is the desktop app's `library.json`: an object with `version` and one list per tab (`games`,
`consoles`, `movies`, `music`, `books`, `comics`) plus `lists` (your collections).

## Covers

Cover names are plain file names (letters, digits, `.`, `-`, `_`; up to 80 characters). A changed picture gets a new
name, so covers can be cached for good.

| Request | Answer |
|---|---|
| `GET /api/v1/covers` | The names of all covers and photos: `["…"]`. |
| `GET /api/v1/covers/<name>` | The picture. |
| `PUT /api/v1/covers/<name>` | Body: the picture's bytes (up to 40 MB). `204`. |
| `DELETE /api/v1/covers/<name>` | Removes the picture and its small copy. `204`. |
| `GET /api/v1/covers/small` | The names that have a small copy: `["…"]`. |
| `GET` / `PUT /api/v1/covers/small/<name>` | A small copy (360 px tall), made by the interface. |

## Look-ups

The services Hakobune looks things up in don't let web pages read their answers, so Hitsu asks for the page. Only
these services and their picture servers are reachable, only over HTTPS.

| Request | Answer |
|---|---|
| `POST /api/v1/fetch/text` | Body: `{"url":…,"auth":…,"body":…}` (`auth`: a bearer token; `body`: JSON to POST). The service's answer as text, up to 2 MB. |
| `GET /api/v1/fetch/image?url=…` | A cover picture from a look-up, up to 15 MB. |
| `GET /api/v1/search?site=…&q=…` | `{"url":…}`: the address of a store's search ("Search on…"). |

## Game list and imports

| Request | Answer |
|---|---|
| `GET /api/v1/games/status` | Whether the game list (LaunchBox Games Database) is downloaded, and how a download is going. |
| `POST /api/v1/games/fetch?date=YYYY-MM-DD` | Starts downloading the game list (about 110 MB). `204`. |
| `GET /api/v1/games/platform?name=…` | One platform's games. |
| `POST /api/v1/import` | Body: a zipped CSV or a GAMEYE backup (up to 250 MB). The rows as JSON. |
