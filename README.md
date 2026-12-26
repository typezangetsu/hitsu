> **Hitsu is part of [Hakobune](https://github.com/typezangetsu/hakobune) since 0.19.0.** The code and its history are there under
> [`server/`](https://github.com/typezangetsu/hakobune/tree/main/server), and one version covers the app and the server. This repository is archived.
> What to change if you run Hitsu: [Coming from Hitsu](https://github.com/typezangetsu/hakobune/blob/main/server/README.md#coming-from-hitsu).

<img src="packaging/art/hitsu-header.png" alt="櫃 HITSU" width="100%">

# Hitsu (櫃)

The self-hosted server for [Hakobune](https://github.com/typezangetsu/hakobune), the catalogue for games, consoles, movies and
TV, music, books and graphic novels. It keeps a library on a computer at home and serves the Hakobune interface to every
browser on your network. For Docker, Windows, macOS and Linux.

<p>
	<img src="https://raw.githubusercontent.com/typezangetsu/hakobune/main/docs/screenshots/wall.png" width="32%" alt="Wall">
	<img src="https://raw.githubusercontent.com/typezangetsu/hakobune/main/docs/screenshots/grid.png" width="32%" alt="Grid with an item open">
	<img src="https://raw.githubusercontent.com/typezangetsu/hakobune/main/docs/screenshots/stats.png" width="32%" alt="Stats">
</p>

> **Hitsu is in pre-alpha.** Everything needs a login, but it hasn't been tried by many yet: the home network or a VPN is
> still the better place for it than the open internet. Use HTTPS when it's reached from outside.

## Features

- Accounts, each with a library of its own: a username and password, or signing in with an OIDC provider (Authentik,
  Authelia, Keycloak, Pocket ID and others)
- The whole Hakobune interface in a browser: look-ups, barcodes, all views, stats and themes
- The [Hakobune](https://github.com/typezangetsu/hakobune) desktop app (0.18.0 or newer) connects to it under Settings → Library, keeps a
  full copy and sends its changes when the server can be reached
- The same data folder as the desktop app (`library.json`, `covers/`, `Backups/`): copy the folder to move a library either way
- One program with the interface built in, or a Docker image of about 20 MB that runs as user 1000
- Changes from two devices are combined; when both changed the same thing, the replaced version is kept in `Backups`
- Everything goes through a small [HTTP API](docs/api.md)

Coming: sharing a library between accounts.

## Installation

### Docker

Save this as `compose.yaml` in a folder of its own:

```yaml
services:
  hitsu:
    image: ghcr.io/typezangetsu/hitsu:latest
    container_name: hitsu
    restart: unless-stopped
    ports:
      - "8550:8550"
    volumes:
      - ./data:/data
    environment:
      HITSU_HOSTS: ""   # names it's reached by besides IP addresses and localhost, comma-separated
```

```sh
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
```

To update: `docker compose pull && docker compose up -d`. The image runs on Intel/AMD and ARM (such as a Raspberry Pi with a
64-bit system). To build it yourself: `docker build -t hitsu .` in this repository.

Open `http://<the computer's address>:8550` in a browser. **Do it right away: whoever comes first
makes the first account, and becomes the admin.** The library lives in `./data` (the `/data` volume). The
container runs as user 1000; give that user the folder, or set `user:` in the compose file.

### With apt or pacman

Add [the package repository](https://github.com/typezangetsu/packages) once, install `hitsu`, then `sudo systemctl enable --now hitsu`.
The settings are in `/etc/hitsu.conf`, the library in `/var/lib/hitsu`.

### As a program

Download the file for Windows, macOS (Apple silicon) or Linux from [Releases](https://github.com/typezangetsu/hitsu/releases) and start it. On
macOS and Linux, allow it to run first with `chmod +x`. The files are not signed yet, so Windows and macOS ask before the first start.

Or build it, with Rust installed (rustup.rs):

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
| `HITSU_URL` | empty | Its address as people type it, such as `https://hitsu.example.com`. Used in invite links and for OIDC. |
| `HITSU_PROXIES` | empty | IP addresses of the reverse proxies in front of it, comma-separated. Only from these it believes `X-Forwarded-For`, so that wrong passwords are counted per visitor and not for everyone together. |
| `HITSU_HOSTS` | empty | Names it may be reached by besides IP addresses and `localhost`, comma-separated, such as `hitsu.example.com`. |

Hitsu answers only to IP addresses, `localhost` and the names in `HITSU_HOSTS`. That stops another website from
pointing a name of its own at your server and reading the library through your browser. If you reach it by name (a
reverse proxy, or a name in your router), add that name.

## Accounts

The first visitor makes the first account. It's the admin, and gets the library that's already in the data folder. Under
Settings, People an admin adds others and sends each an invite link: it opens a page to choose a password, works once and ends
after 7 days. Everyone has a library of their own, in `people/<id>/` in the data folder; when an account is removed, its library
stays there as `people/removed-<id>`.

Settings, Account has the password, the signed-in browsers and desktop apps, and tokens for scripts and other apps.

**Forgot a password:** an admin makes a new link under People. Without an admin, on the server:

```sh
docker exec hitsu hitsu reset-password <name>                              # Docker
sudo HITSU_DATA=/var/lib/hitsu hitsu reset-password <name>                 # apt or pacman
```

The accounts are in `accounts.json` in the data folder, with passwords as Argon2id. Backups made by Hitsu and exports don't
contain it; a copy of the whole data folder does, so keep that private.

**Updating from 0.2.0 or older:** open Hitsu after the update and make the first account; the library is there afterwards.
Update the desktop app to 0.18.0, then press Sign in under Settings, Library.

### Signing in with OIDC

In your provider, make an OAuth2/OIDC application (confidential, authorization code) with this redirect address:

```
https://hitsu.example.com/api/v1/oidc/callback
```

Give Hitsu these settings and restart it:

| Setting | What it is |
|---|---|
| `HITSU_URL` | Hitsu's address as people type it, such as `https://hitsu.example.com`. It answers to this name too. |
| `HITSU_OIDC_ISSUER` | The provider's issuer address. In Authentik `https://auth.example.com/application/o/<slug>/`, in Keycloak `https://auth.example.com/realms/<realm>`, in Authelia and Pocket ID their own address. |
| `HITSU_OIDC_CLIENT_ID`, `HITSU_OIDC_CLIENT_SECRET` | From the provider. |
| `HITSU_OIDC_NAME` | What the button says: "Sign in with …". |
| `HITSU_OIDC_SIGNUP` | `on`: whoever the provider lets in gets an account at the first sign-in. Off by default: people need an invite, or connect the login under Settings, Account. |
| `HITSU_PASSWORDS` | `off`: signing in with OIDC only. |

The provider has to sign with a key or certificate (RS256, ES256 or EdDSA), not with the shared secret (HS256). In Authentik,
choose a signing key in the provider. When something is missing or doesn't work, Hitsu's log says what.

An account belongs to a login at the provider, never to a matching name or e-mail address.

## Behind a reverse proxy

Hitsu speaks plain HTTP; HTTPS comes from a reverse proxy (Nginx Proxy Manager, Caddy, Traefik). Point the proxy at
port 8550, set `HITSU_URL` and `HITSU_PROXIES`, let it send `X-Forwarded-Proto` (these three do), and let large uploads through
(imports can be up to 250 MB). Barcode scanning by camera needs HTTPS. A login page of the proxy's own (forward auth) in front of
Hitsu keeps the desktop app out; use OIDC instead. For Caddy:

```
hitsu.example.com {
    reverse_proxy 127.0.0.1:8550
}
```

## What's different from the desktop app

- Exports download in the browser instead of going to an Exports folder.
- Settings that belong to the interface (theme, currency, API keys) are kept per browser and person.
- Changes from other devices show up within half a minute, not at once.

## Contributing

Hitsu is in pre-alpha, so plenty will still change. Found something broken or odd? Open an [issue](../../issues) with what
you did and the version from Settings → About. Ideas are welcome there too. Pull requests go against `main`; say what they
change and how you checked it. How the code is laid out and how to run it: [CONTRIBUTING.md](CONTRIBUTING.md).

`hakobune/` is a copy of Hakobune's shared core and interface, pinned to one version; changes to those belong in the
[Hakobune repository](https://github.com/typezangetsu/hakobune).

What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## License

Hitsu is free software under the [GNU General Public License v3.0](LICENSE), like Hakobune: you may use, study, change and
share it, and anything you build from it and hand out must stay under the same license. The fonts in `hakobune/ui/fonts` keep
their own licenses.
