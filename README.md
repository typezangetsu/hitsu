# Hitsu

Hitsu (櫃, "chest") is the self-hosted server for Hakobune. It keeps a library on a computer at home and serves the
Hakobune interface to any browser on your network. Its data folder is the same as the desktop app's (`library.json`,
`covers/`, `Backups/`), so a library moves between the two either way: copy the folder.

**This is the first step (0.1.0).** It has one library and no sign-in. Anyone who can reach it can read and change the
library, so keep it on your home network, or put it behind a reverse proxy that asks for a login. Accounts and sign-in
come later; until then don't open it to the internet.

## Run it with Docker

Build the image, then start it with the example compose file:

```sh
docker build -t hitsu:0.1.0 .
docker compose up -d
```

Open `http://<the computer's address>:8550` in a browser. The library lives in `./data` (the `/data` volume). The
container runs as user 1000; give that user the folder, or set `user:` in the compose file.

## Run it as a program

With Rust installed (rustup.rs), on Windows, macOS or Linux:

```sh
cargo build --release
./target/release/hitsu
```

The interface is built into the program, so the one file is all you need.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `HITSU_DATA` | `./hitsu-data` (`/data` in Docker) | The data folder. Point it at an existing "Hakobune Data" folder to serve that library. |
| `HITSU_ADDR` | `0.0.0.0:8550` | Where it listens. `127.0.0.1:8550` keeps it to this computer (for a reverse proxy on the same machine). |
| `HITSU_HOSTS` | empty | Names it may be reached by besides IP addresses and `localhost`, comma-separated, such as `hitsu.example.com`. |

Hitsu answers only to IP addresses, `localhost` and the names in `HITSU_HOSTS`. That stops another website from
pointing a name of its own at your server and reading the library through your browser. If you reach it by name (a
reverse proxy, or a name in your router), add that name.

## Behind a reverse proxy

Hitsu speaks plain HTTP; HTTPS comes from a reverse proxy (Nginx Proxy Manager, Caddy, Traefik). Point the proxy at
port 8550, add the name to `HITSU_HOSTS`, and let large uploads through (imports can be up to 250 MB). Barcode scanning
by camera needs HTTPS. For Caddy:

```
hitsu.example.com {
    reverse_proxy 127.0.0.1:8550
}
```

## What's different from the desktop app

- Exports download in the browser instead of going to an Exports folder.
- Settings that belong to the interface (theme, currency, API keys) are kept per browser.
- When two browsers save in between each other, the version that would be replaced is kept in `Backups` and the page
  says so, as the desktop app does with two windows. Merging changes from both sides comes next.

## The API

Everything the interface does goes through a small HTTP API under `/api/v1`, described in
[docs/api.md](docs/api.md). It will change until accounts arrive.

## Where the code comes from

Hitsu serves Hakobune's own interface and runs Hakobune's shared core: `hakobune/core` and `hakobune/ui` are a copy from
the Hakobune repository, pinned to one Hakobune version (`hakobune/SOURCE`). After a Hakobune release:
`tools/sync-hakobune.sh <Hakobune checkout> v<version>`, build, run the tests, commit. Change that code in Hakobune,
never here.

## Tests

`cargo test`, then the server in a real browser (Playwright and Chromium):
`node tools/test-hitsu.cjs target/release/hitsu`.

## License

GPL-3.0-only, like Hakobune.
