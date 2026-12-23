# Hitsu API (v1)

What Hitsu answers under `/api/v1`. The Hakobune interface uses exactly this, nothing hidden. **It isn't stable yet:**
it may change until accounts and app tokens arrive, after which `/api/v1` keeps working and changes go into
a new version.

## Rules

- Every request that changes something (`PUT`, `POST`, `DELETE`) needs the header `X-Hitsu: 1`; without it the answer
  is `403`. A plain form or another website's page can't send that header without asking first, and Hitsu never agrees.
- Requests by a name Hitsu wasn't told about (`HITSU_HOSTS`) get `421`.
- Errors come back as a plain sentence with a `4xx` or `5xx` status.
- There's no sign-in in v1 yet.

## Library

| Request | Answer |
|---|---|
| `GET /api/v1/info` | `{"app":"Hitsu","version":"0.1.0","hakobune":"0.15.0","data":"/data"}`: Hitsu's version and the Hakobune version it serves. |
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
