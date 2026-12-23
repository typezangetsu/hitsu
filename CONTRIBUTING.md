# Working on Hitsu

The rules for versions are at the top of [CHANGELOG.md](CHANGELOG.md).

## Layout

| Path | What |
|---|---|
| `src/main.rs` | The server (Rust): the API, the interface it serves, which names it answers to |
| `src/people.rs` | Accounts, passwords, signed-in browsers, tokens and invites |
| `src/oidc.rs` | Signing in with an OIDC provider |
| `hakobune/core/`, `hakobune/ui/` | A copy of Hakobune's shared core and interface, pinned to one version (`hakobune/SOURCE`) |
| `docs/api.md` | The HTTP API |
| `tools/` | `sync-hakobune.sh` refreshes the copy; `test-hitsu.cjs` checks the server in headless Chromium, `test-desktop.cjs` two desktop apps connected to it, `test-logins.cjs` that every route needs a login, `test-oidc.cjs` and `test-oidc-page.cjs` OIDC against a small provider (`provider.cjs`) |
| `Dockerfile`, `compose.yaml` | The Docker image and an example to run it |
| `packaging/art/` | The logo |
| `.github/workflows/build.yml` | Builds and tests for all three systems and Docker on every push to `main` and on pull requests |

## Where a change belongs

Never change anything in `hakobune/`: the next copy overwrites it. The interface, look-ups, imports and the library's
format are changed in [Hakobune](https://github.com/typezangetsu/hakobune) and copied here after its release:
`tools/sync-hakobune.sh <Hakobune checkout> v<version>`, then build, run the tests and commit. Everything about
serving it (the API, access, Docker) belongs here.

## Working on it locally

Hitsu needs only Rust ([rustup.rs](https://rustup.rs)); there is no build step for the interface. `cargo run` starts it
on port 8550 with its library in `./hitsu-data`.

Tests: `cargo test`, then the server in a real browser (Playwright and Chromium):
`node tools/test-hitsu.cjs target/release/hitsu`.

Pull requests go against `main`; say what they change and how you checked it.
