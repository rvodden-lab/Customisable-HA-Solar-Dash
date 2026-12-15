# Customisable HA Solar Dash

**0.3.0-beta.1 release candidate — configurable artwork, equipment and automatic power lines.**

Experimental Home Assistant dashboard card. Tested locally on HA 2026.12.2,
with desktop and phone layouts. Actual HACS/Marketplace installation on another
instance is still an acceptance check, not a claimed result.

![Synthetic desktop preview, no personal images](docs/images/desktop.png)

[Phone preview](docs/images/mobile.png). These previews use synthetic readings
and the plain built-in scene; missing historical counters are intentional.
Users supply their own background/car images.

This version adapts the household's existing customised **Sigenergy Flow Card v75**
rather than replacing it with a simplified diagram. It preserves the original
scene/sidebar styling, animated energy flows, battery panel, daily totals,
period picker, historical power graphs, statistics and detail dialogs.

The original working `sigenergy-flow-card` is neither registered nor modified by
this project. This fork registers **`customisable-solar-card`**.

Repository: <https://github.com/rvodden-lab/Customisable-HA-Solar-Dash>

## What is configurable

- All original entity mappings through HA entity selectors.
- House image, day/night/weather variants or an existing weather-image folder.
- Primary inverter, battery and charger artwork positions/sizes.
- Main reading positions and opt-in automatic right-angle energy lines.
- Saved manual SVG paths and optional extra-link waypoints.
- Additional independently mapped inverters, battery stacks and measured links.
- User-provided vehicle images/packs; legacy full-canvas overlays can remain local.
- Manually uploaded house/car folders, with flat or day/night-subfolder naming;
  see the [image pack guide](docs/image-packs.md).
- Registered-pack chooser, standard storage/naming instructions and copyable
  [house/car image-generation prompts](docs/image-prompts.md) in the editor.

House and vehicle images are **not included in source or release ZIPs**. The
shared project includes generic Apache-2.0 equipment SVGs plus a transparent
placeholder. No product photos or manufacturer logos are bundled.

**No drag-and-drop editor yet:** positions use numeric controls. Automatic lines
follow equipment and marker positions; manual routes remain available. There is no
automatic allocation of plant readings between inverters/batteries. Per-device
nodes display only independently selected sensors.

## Install with HACS / Marketplace

Once the owner has published the public repository and release:

1. Open HACS/Marketplace and add the repository URL under **Custom repositories**,
   category **Dashboard**:
   `https://github.com/rvodden-lab/Customisable-HA-Solar-Dash`
2. Find **Customisable HA Solar Dash** and download it. If selecting this beta
   requires pre-release versions, enable that option.
3. Confirm the JavaScript-module resource is registered (HACS normally does this):
   `/hacsfiles/Customisable-HA-Solar-Dash/customisable-solar-card.js`
4. Reload the frontend, then add the card shown below. On iOS, reset the frontend
   cache if the old JavaScript remains loaded.

This repository is not yet claimed to be in the default catalogue.
The release module embeds its code and generic equipment artwork in one file.

## Manual installation

1. Download `customisable-solar-card.js` from the reviewed release, or build it
   locally with `npm ci --ignore-scripts` and `npm run build`.
2. Copy the **built** file from `dist/` to
   `config/www/customisable-solar-dash/customisable-solar-card.js`.
   You do not need the development `src/` or `assets/` directories.
3. Register this as a **JavaScript module** dashboard resource:

   `/local/customisable-solar-dash/customisable-solar-card.js?v=0.3.0-beta.1`

4. Refresh/reload your browser and add a card:

```yaml
type: custom:customisable-solar-card
schema_version: 2
title: "Power"
name: ""
scene:
  auto_routes: true
```

5. Open the card editor to select entities and provide your local image URLs.
   For easier pack selection, create your local catalogue from
   `examples/image-pack-catalog.json` and use Choose an installed image pack.

## Editor menus

- **Choose an installed image pack** is the normal house/car selection workflow.
- **Title** contains just heading/subtitle; duplicated artwork override fields
  are hidden, not deleted from existing configurations.
- **House picture** chooses Fill (default, crop without stretching) or Fit
  (whole photo, possible borders).
- **Main inverter / battery / car charger — image and position** have numeric
  scene-coordinate controls and optional image URLs. Upload equipment artwork
  under `www/image/solar-packs/equipment/`.
- **Add separate equipment** has Battery, Inverter and Car charger buttons.
  Separate devices have percentage-based positions and their own entity mappings.
- **Equipment labels — main layout** independently places Solar, Home,
  battery/SigenStor, Grid and the charger-reading group using scene coordinates.
  Each separate device also has independent label x/y percentage controls.
- **Automatic power lines** attaches the native routes to equipment edges and
  the existing Solar/Home/Grid markers. Move either and the routes recalculate.
  The router avoids equipment and reading boxes, not features in your photo.
  If artwork overlaps, it warns rather than drawing misleading cables.
  Extra links with explicit endpoints/waypoints preserve their manual overrides.
- **Energy lines — coordinates and waypoints** selects a native energy line,
  label leader or existing extra device link. Edit start/end coordinates,
  add/remove waypoints and use the schematic route preview. Curved routes are
  preserved until explicitly converted to straight segments. This is not a
  drag-and-drop editor. Main/leader coordinates are scene units; extra links
  use percentages. Switch off automatic routing to edit native manual paths;
  your previous manual paths remain saved while automatic mode is enabled.
- **Advanced layout** retains primary scene JSON and a copyable, current-context
  LLM prompt for route/label edits using a screenshot. It is not drag-and-drop.
- **Advanced connections** retains extra measured-link JSON for multi-device
  systems; it is optional for a standard single-system layout.
- Legacy `vehicle_packs` arrays and explicit house/day/night image settings
  remain supported in YAML/runtime, but no longer have duplicate ordinary forms.
- **Image pack catalogue setup** contains the catalogue URL. The local catalogue
  and distributed example contain instructions for adding entries.

When upgrading from 0.1, reload the whole browser page: custom elements cannot
be redefined in a tab that already loaded the prototype. The schema changed;
read the [configuration and migration guide](docs/configuration.md).

No Core restart is needed. Test on a separate dashboard before adopting it.
HACS downloads the single JavaScript module, not the manual-install ZIP.
Fresh HACS installation has not yet been validated and no release is published
by the build commands.

## Matching an existing household

The default geometry preserves the source card's layout. Set `scene.image` or
`scene.weather_directory` to your house artwork. Existing full-canvas vehicle
overlays can be referenced through `vehicle_artwork_directory` and
`vehicle_artwork_entity`. Those paths and entities belong in the **installation's
dashboard configuration**, not in this repository.

The source household's test dashboard references its existing local artwork;
the images themselves are never copied to the development project.

The original dashboard's separate Octopus billing/savings markdown, graph
helpers, and Wheel of Fortune controls are **not** part of the card. They remain
untouched on the working dashboard and are not bundled as portable features.

## Multiple inverters and batteries

Keep native entity mappings on plant totals for summary/history. Add per-device
entries under `equipment`; choose each inverter/battery's actual sensor IDs.
Extra equipment and connections never contribute to plant totals, preventing
double counting.

`scene.replace_equipment: true` hides the original primary inverter/battery
images and aggregate battery label, allowing a separately mapped arrangement.
It does not remove the plant-level battery sidebar. See
[two-inverter example](examples/two-inverters.yaml).

Individual modules/stacks need individual readings. If those readings do not
exist, show an aggregate rather than inventing a split. Extra measured links
have their own direction and wattage threshold.

## Development and verification

Use Node 22+, Python 3 and Chromium/Chrome. esbuild is a pinned build-only
dependency; the installed card has no npm dependencies:

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
npm run test:browser
npm run package
```

The browser fixture tests both modular source and the actual single-file
distribution at desktop and phone widths using mocked HA forms/network calls.
It verifies the
preserved DOM, per-device updates, editor events and geometry isolation, but
**does not prove live historical API or native editor compatibility**. Those need
live HA testing and screenshots. Multi-inverter acceptance needs a real
multi-inverter installation.

`src/sigenergy-base.js` is a generated, attributed derivative of the deployed
v75 source. `tools/vendor_base.py` documents the exact guarded transformations.
It removes all embedded images and household paths, moves scene geometry into
per-instance objects, and strips original element registration. The generated
file is committed/distributed so installers do not need the original source.
No build command reads HA credentials, modifies HA, or publishes to GitHub.
See [release preparation](docs/release.md) and [changes](CHANGELOG.md).

The previous 0.1 prototype files remain for development/regression reference,
but are not imported or shipped in the release ZIP.

## Privacy, updates and licensing

- Household settings live in HA dashboard configuration, separate from code.
- Do not commit private house photos, entity IDs containing account details,
  credentials, tokens, or any `secrets.yaml` content.
- `/local/` files should be treated as publicly accessible to anyone able to
  reach that HA endpoint. Remote image URLs contact their host from the browser.
- Historical/forecast access uses the authenticated HA frontend APIs already
  used by the original card; extra device overlays do not control equipment.
- The inherited card supports configured HA actions and a DC-limit more-info
  dialog; retain HA permissions/confirmation safeguards for any controls.
- Preserve schema compatibility or provide a migration when updating.

Apache-2.0; see [LICENSE](LICENSE) and [NOTICE](NOTICE).
Original engine copyright **2025–2026 Jean-Yves Avenard**.
The generic equipment artwork is also Apache-2.0; see
[PROVENANCE](assets/equipment/PROVENANCE.md).
Not an official Sigenergy product and not endorsed by the original author.
