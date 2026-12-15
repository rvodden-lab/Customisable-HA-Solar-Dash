# Archived 0.1 prototype README — not the current implementation

**Development preview 0.1.0-dev.1 — not yet installed or verified in live Home Assistant.**

A dependency-free Home Assistant dashboard card for solar systems, initially
targeting Sigenergy Local Modbus. Pick your entities in the card editor; manually
position any number of inverters, battery stacks, chargers and vehicles.

Repository: <https://github.com/rvodden-lab/Customisable-HA-Solar-Dash>

This is a separate frontend implementation inspired by a customised
Sigenergy Flow Card installation. It neither replaces nor registers the existing
`sigenergy-flow-card`. It is not a backend integration and creates no sensors.

## Current scope

- Home Assistant entity selectors for plant totals and each equipment entry.
- Independently mapped inverters and battery stacks; no automatic allocation of
  plant power across devices and no double-counted totals.
- Percentage-based equipment positions/sizes, rotation, labels and image URLs.
- Energy connections with manual waypoints, measured power, reversible direction,
  configurable colour and minimum power threshold.
- User-provided house and vehicle images, optional night/weather variants.
- Vehicle-pack selection in the card, optionally controlled by an existing
  `input_select`/`select` whose state matches a pack ID.
- Bundled inverter, battery and charger equipment images only; see the
  [artwork rights review](assets/equipment/PROVENANCE.md) before redistribution.
- Click a reading/device to open Home Assistant's entity more-info dialog.
- Missing readings show `—` and a warning; no simulated energy animation.

**Not in this first preview:** the original card's historical graphs, Sankey
calculations, solar forecast, Octopus costs/savings, weather generation,
drag-and-drop editing, image uploads, automatic equipment discovery, or import
of the old card configuration. The manual preset is neutral, not a copy of the
owner's private house layout.

## Manual installation (when ready to test)

Installation changes HA and is **not performed by the development scripts**.
Test in a separate dashboard before adopting this card.

1. Build a local ZIP with `npm run package`, or use a reviewed release ZIP once
   releases are published. The repository does not currently guarantee a release.
2. Extract the ZIP into `config/www/customisable-solar-dash/`.
   Keep `src/` and `assets/` beside the entry file; do not copy only the main JS.
3. In HA, add a **JavaScript module** dashboard resource:
   `/local/customisable-solar-dash/customisable-solar-card.js?v=0.1.0-dev.1`.
4. Refresh the browser. Add **Customisable Solar Dash** from the card picker, or:

```yaml
type: custom:customisable-solar-card
schema_version: 1
title: "Solar power"
```

5. Open the visual card editor. Choose plant entities, add equipment, and choose
   each device's actual readings. Coordinates and waypoint routes are manual.
6. Provide your own house and vehicle images under `www/`; use their `/local/`
   URLs. No house or vehicle artwork is distributed.

The editor uses HA's `ha-form` selectors. This frontend component is not a
guaranteed public API; live compatibility needs testing. If HA has not loaded the
form component, open a built-in card's editor once and reopen this editor.
YAML editing is always available.

The `hacs.json` describes a future ZIP-release installation. HACS installation
has **not** been validated, and no release has been published. Do not treat this
metadata as evidence that one-click installation is ready.

## Configuration guide

See [configuration reference](docs/configuration.md) and
[two-inverter example](examples/two-inverters.yaml).
Example entity bindings are deliberately empty: users select their own entities
rather than importing somebody else's device IDs.

### Measurements and safety

- Power units: `W`, `kW`, `MW`; internally normalised to watts.
- Energy/capacity units: `Wh`, `kWh`, `MWh`; displayed in kWh.
- State of charge: `%` between 0 and 100.
- Unsupported/missing units do not silently become watts.
- Plant summaries use only selected plant entities. Device readings are never
  added to plant totals.
- Each connection uses its **own selected measured power**. Positive power goes
  from `from` to `to`; negative power reverses it. Use `multiplier: -1` when a
  device's sign convention requires it. Thresholds are in watts.
- A line between inverter and battery must use battery-link power, not total
  inverter AC output. A plant sensor is not a substitute for per-device readings.
- If the integration has no individual battery reading, leave it unmapped.
- Visibility entities must be binary sensors or input booleans: `on` shows the
  equipment; every other state, including unavailable, hides it.
- This card never calls a control service, sets charging limits, or creates
  cost/statistics sensors.

### Image privacy

Local `/local/` images are served from HA's `www/` folder and should be treated
as publicly accessible to anyone able to reach that endpoint. Do not use images
containing secrets or identifying details you do not want to expose.
HTTP(S) image URLs may contact third-party hosts from each viewer's browser.
Prefer local assets; HTTPS HA pages may block remote HTTP images.

Keep your personal images and site configuration **outside this repository**.
Never commit tokens, passwords, `secrets.yaml`, account IDs or private house
photos. There are no credentials or site-specific entity defaults in this project.

## Development

Node.js 22+ and Python 3; no npm dependencies or npm install required.

```sh
npm run check
npm test
npm run test:browser
npm run package
```

Pure model tests run with Node's built-in test runner. `test:browser` additionally
requires Chromium and runs desktop/mobile checks. `test/browser.html` is an
offline DOM harness with **mocked HA components**, not a real HA acceptance test.
Serve the repository over HTTP and open that page to test card/editor interaction.

The allowlisted packaging script includes only runtime JS, equipment files,
the unbound two-inverter example and required documentation/licence notices.
It does not package local test data, screenshots, `.git`, node modules or
personal image folders.

Before a real release:
1. Clear equipment artwork redistribution rights.
2. Test the native entity selectors in the target HA version.
3. Map a real multi-inverter/battery installation and verify flow directions.
4. Check desktop/mobile layout, unavailable sensors and reduced motion.
5. Test HACS ZIP installation and asset loading.
6. Preserve `schema_version: 1` compatibility or supply an explicit migration.

## Credits and licence

JavaScript/Python code: Apache-2.0, see [LICENSE](LICENSE).
Upstream design acknowledgement and scope distinction: [NOTICE](NOTICE).
Equipment art has separate, unresolved provenance; the code licence does not
grant artwork or trademark rights. This is not an official Sigenergy product.
