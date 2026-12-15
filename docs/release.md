# Preparing and publishing a beta

Target repository: `rvodden-lab/Customisable-HA-Solar-Dash`.
Candidate: `v0.3.0-beta.1`. Preparing files does not publish anything.

## Local checks

```sh
npm ci --ignore-scripts
npm run test:release
```

Node 22+, Python 3 and Chromium/Chrome are required. The browser runner uses
local mocked Home Assistant data, not HA credentials. `CHROME_BIN` can name the
browser executable. The real iOS app and a fresh HACS installation must still
be tested separately.

Artifacts:

- `dist/customisable-solar-card.js`: single-file HACS release asset.
- `dist/customisable-solar-card.zip`: manual-install package, not a HACS ZIP.
- `dist/build-meta.json`: version, build inputs and JS SHA-256.

The generated module is intentionally allowed into git. Its embedded artwork
and runtime code do not need adjacent `src/` or `assets/` folders.
Do not put the modular development entry at repository root: HACS could download
it instead of the self-contained `dist/` build. The source entry is `src/index.js`.
`hacs.json` explicitly selects `customisable-solar-card.js`.

## Before any push

1. Review `git diff` / untracked files. Exclude live dashboard exports, household
   pictures, account-specific sensor IDs, credentials and backups.
2. Confirm the existing remote/history; do not force-push or replace remote work.
   If the GitHub repository already contains commits, clone it and merge this
   candidate into a review branch rather than pushing unrelated history.
3. Check `LICENSE`, `NOTICE`, artwork provenance and the attributed upstream
   source. Keep the upstream notices in the compiled module.
4. Use public visibility only when the owner approves. Public repositories are
   required for custom HACS installs.
5. A public release is a separate approved action.

## Publishing, once approved

Push reviewed source and the built `dist/customisable-solar-card.js`.
Create a GitHub **pre-release** tagged `v0.3.0-beta.1`; attach:

- `dist/customisable-solar-card.js`
- `dist/customisable-solar-card.zip`
- `dist/build-meta.json`

Use `CHANGELOG.md` as the release notes. Beta users may need to enable pre-release
versions when selecting the release in HACS/Marketplace. Do not describe the
project as officially listed or Marketplace-validated.

Then ask a tester on a different instance to install via Custom repositories,
category Dashboard, and verify the registered module URL and all icons load.
Test startup without a local image catalogue, custom entities, updates, mobile,
manual/automatic mode and rollback to a known release.

## CI

The included workflow checks pull requests/pushes and can be started manually.
It builds and uploads an Actions artifact only. It does **not** push commits,
create tags or publish GitHub releases.
