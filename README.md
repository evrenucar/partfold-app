# <picture><source media="(prefers-color-scheme: dark)" srcset="App/public/partfold-white.svg"><img src="App/public/partfold.svg" width="214" alt="Partfold"></picture>

**An inventory for the things in your workshop.** Find a component, follow its location down to the drawer, check how many are available and see who borrowed the last one.

[**Open the app ↗**](https://evrenucar.github.io/partfold-app/app/) · [Take a tour](https://evrenucar.github.io/partfold-app/#tour) · [Latest release](https://github.com/evrenucar/partfold-app/releases/latest) · [Test results](https://github.com/evrenucar/partfold-app/actions/workflows/checks.yml)

[![Partfold in Orbit 2060 showing product photos and the selected ESP32 board](site/inventory.webp)](https://evrenucar.github.io/partfold-app/app/#sample/000509)

## Try it in a minute

1. Open the [40-item sample workshop](https://evrenucar.github.io/partfold-app/app/#sample/000509). Try searching for `509`, `multimter` or `Printer controller`.
2. Open **Atlas** to explore the printer box. Move a board to the backpack and inspect the change in **Activity**.
3. Choose **Sample inventory → My inventory** to start with an empty collection. Choose **Workspace → Display** to switch between Classic, Relay, Station, Vector, Index and Orbit 2060.

**Keep a backup.** The public app saves to this browser on this device. Clearing site data can remove your inventory. Use **Data & backups → Download ZIP** before changing devices. The ZIP includes your photos, linked Markdown, CSV tables, history and an offline viewer. Keep it private.

## Choose where to work

| Mode | Where records live | How to start |
| --- | --- | --- |
| Browser or phone | This browser, with offline editing after installation | [Open Partfold](https://evrenucar.github.io/partfold-app/app/) and check offline readiness in **Data & backups** |
| Local computer | A folder you control, with CLI and optional linked notes | [Run locally](#run-on-your-computer) |
| Private shared folder | One running computer, accessible to your devices over Tailscale | [Private access](docs/folders.md) |
| Experimental sync | Independent sample copies, local Git history and owner review | [Three-device trial](docs/sync.md) · **Fictional data only** |

## Run on your computer

Install Node.js 22 or later. No package install or build step is needed for the local server.

```sh
git clone https://github.com/evrenucar/partfold-app.git
cd partfold-app
node App/server.mjs
```

Open the address printed by the server. Append `/index.html#example` for a separate, editable example folder. On macOS, **Start Partfold.command** can also serve the app privately through [Tailscale](https://tailscale.com/download). Keep the computer awake for shared-folder access. The public website has no connection to that folder.

## Guides

- [Workshop handbook](docs/workshop.md) — photo intake, labels, loans, missing items and buying.
- [Search](docs/search.md) — exact codes, aliases and local word matching.
- [Files and backups](docs/folders.md) — portable archives, local folders and optional Obsidian notes.
- [CLI and agents](docs/cli.md) — inventory lookup, proposed changes and owner approval.

## Development

```sh
node --test App/*.test.mjs site/*.test.mjs
node App/check-live.mjs
node App/check-sync.mjs
node site/build.mjs
```

Checks use temporary inventories. GitHub Actions runs them on Linux and macOS. A passing build of `main` publishes the static site from `.build/pages`.

## License

© 2026 Evren Uçar. [Personal, noncommercial use](LICENSE) is permitted. Commercial use, redistribution and hosting for others require permission. [Bundled components](App/public/LICENSES.txt) and [YAML](App/vendor/yaml.LICENSE) retain their own licenses.

The sample workshop uses [product photographs from Adafruit Industries](App/Photo%20sources.md). Rights to those photographs remain with their respective owners.
