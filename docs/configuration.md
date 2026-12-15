# Configuration — restored card, schema version 2

This is the preserved Sigenergy card engine. Configuration uses native mapping
names rather than the simplified prototype's `plant` section.

## Native settings

```yaml
type: custom:customisable-solar-card
schema_version: 2
title: "Power"
name: ""
sigenergy_backend: sigenergy_local_modbus
entities:
  pv_power: ""
  home_power: ""
  battery_power: ""
  battery_soc: ""
  battery_capacity: ""
  grid_import_power: ""
  grid_export_power: ""
```

Empty/omitted entity mappings use the original engine's Sigenergy defaults.
`false` disables a mapping. Select actual entity IDs in the editor. There is
also a `sigenergy2mqtt` backend. The advanced entity section exposes all native
history, daily/lifetime counters, PV, phases, forecast and charger mappings.

The native battery, power/history, statistics, period picker and popup behavior
are preserved. Existing native settings such as `battery_present`,
`show_forecast`, `home_entities`, `pv_strings`, `theme` and `date_format` pass
through to the base card.

`image_pack_catalog` defaults to `/local/image/solar-packs/catalog.json`.
This optional local JSON index populates the editor's house/car chooser.
Its entries are copied into normal scene/vehicle fields when selected; runtime
rendering does not depend on the catalogue. See [pack storage and catalogue
instructions](image-packs.md). Generation prompts are in [image-prompts.md](image-prompts.md).

## Scene image settings

`scene.image_fit`: `fill` (default) crops the picture to fill the scene image
viewport without stretching; `fit` preserves the complete picture and can leave
borders. This is available under **House picture** in the editor. Equipment and
routes do not move automatically when the photo crop changes.

`scene.image`: default house image URL.
`scene.image_night`: optional night image.
`scene.weather_images`: mapping such as `rainy-night` to a URL.
`scene.weather_directory`: optional folder ending `/`, containing weather-named
files such as `cloudy-day.webp`, `cloudy-night.webp`, `sunny-day.webp` and
`clear-night.webp`. `scene.weather_extension`: `webp` (default), `png`, `jpg`
or `avif`.

`scene.weather_layout`: `flat` (default), or `day-night` for
`day/cloudy.jpg` / `night/cloudy.jpg` style folders.
See the [complete pack naming guide](image-packs.md).

Explicit image settings take precedence over the directory. To use the full
weather directory, leave `scene.image` empty. Day/night follows the original
sun/HA behavior. A missing file falls through the native cloudy-image handler
and ultimately the transparent placeholder, not a shipped household photo.

## Native geometry

### Automatic routes

Set `scene.auto_routes: true`, or enable **Automatic power lines** in the editor.
It is opt-in; omitted/false preserves manual routes.
Lines attach to primary equipment edges and the existing Solar, Home and Grid
markers. The marker text/content is measured after responsive fitting, so
phone layouts do not treat CSS-stretched containers as full-scene obstacles.
Mobile wire widths remain readable instead of shrinking with the scene.

Moving equipment/markers recalculates routes without rewriting saved
`scene.flows` or `scene.leaders`. Switching automatic mode off restores those
manual paths. Additional links without explicit start/end/waypoints also use
automatic routing. A link's explicit geometry remains a manual override.

The graph preserves native flow IDs and sensor-based direction/animation.
It cannot infer electrical connections from a photo or split plant power into
per-device values. It avoids equipment/reading boxes, not objects in artwork.
Overlapping equipment can make routing impossible; separate it if warned.

The source preset uses a **1676 × 943** scene (56 top + 827 photo + 60 bottom),
preserving the existing layout. The recommended legacy artwork is 1676 × 941;
the scene and image dimensions are not interchangeable.
These fields use scene coordinates (not percentages):

| Setting | Shape |
| --- | --- |
| `scene.photo` | `width`, `height`, `top`, `bottom`, `bleed`; scene height = top + height + bottom |
| `scene.inverter` | `x`, `y`, `width`, `height`, optional `image` |
| `scene.battery` | Same |
| `scene.charger` | Same; y is a scene coordinate, converted to the engine's photo-relative anchor |
| `scene.vehicle` | `x`, `y`, `width`, `height` |
| `scene.charger_label` | `x`, `y` |
| `scene.readings` | `pv`, `home`, `battery`, `grid`: each `[x, y, "top"/"bottom"]` |
| `scene.flows` | Native flow ID → SVG path string |
| `scene.leaders` | Four SVG paths, in solar/home/battery/grid order |

Native flow IDs: `solarFlow`, `solarLink`, `inverterFlow`, `batteryFlow`,
`homeFlow`, `gridFlow`, `acFlow`, `carChargeFlow`.
Routes retain the native comet/glow animation. Manual overrides are reapplied
after responsive fitting. Two card instances cannot alter each other's layout.

The editor has numeric position/size/image controls for the primary inverter,
battery and car charger. Their x/y are top-left scene coordinates. Images can
be uploaded to `www/image/solar-packs/equipment/` and referenced with `/local/`.

**Advanced layout** retains the full scene JSON for label anchors and routes.
It includes a copyable LLM prompt, populated with the current full geometry and
coordinate definitions; attach a screenshot and desired positions yourself.
Review image references before sharing. Return/paste only a scene object,
not a card or equipment array. Nothing is submitted to an LLM automatically.
Numeric changes are reflected in the advanced JSON. In dashboard YAML use
normal YAML mappings and block sequences. Paths are validated numeric SVG
geometry, not arbitrary markup.

## Separate equipment

`equipment` is a list with:

- Stable `id`, display `name`, `type` (`inverter`, `battery`, `charger`, `vehicle`,
  `solar`, `grid`, `home`).
- `x`, `y` centre coordinates in **percent** of scene size.
- `width`, `height` as percentages; optional `rotation`.
- `entities`: `power`, `soc`, `capacity`, `energy`.
- Optional `image`, `image_night`, `weather_images`, `visible_entity`.
- For vehicles, optional `vehicle_pack` and `vehicle_pack_entity`.
- Optional `label_x`, `label_y`: independent label position, in percent. The
  label is horizontally centred at label_x, with its top at label_y.
  If omitted, labels retain their original position below their equipment.

Each equipment entry has entity selectors in the editor. Separate equipment
does not modify plant totals, native charts or native battery estimates.

## Label coordinate controls

**Equipment labels — main layout** exposes `scene.readings` for Solar (`pv`),
Home, battery/SigenStor and Grid. Coordinates use the primary scene grid.
Top/bottom identifies the vertical edge anchored at y, measured from the top.
Explicitly placed labels are not shifted by the old narrow-screen offset.

Charger readings use `scene.charger_label.x/y`: x is the reading group's left
edge, y its vertical centre. This positions the native AC/DC group together.
There is no separate native inverter caption; separately added inverters have
their own label controls.

Moving labels never moves equipment or rewrites saved manual paths. With
automatic routing enabled, visible lines follow the new positions.
With automatic routing disabled, use the energy-line selector to edit paths.

`scene.replace_equipment: true` hides the primary equipment images and native
aggregate battery label. `scene.hide_native_flows: true` hides native routes
when constructing a wholly custom equipment layout. Native plant-reading
positions can still be set independently.

## Separate connections

`connections` entries have `id`, `from`, `to` (equipment IDs), `power_entity`,
`multiplier` (default 1), `threshold` (default 25 W), `color` (hex) and optional
`points` (intermediate percentage coordinate pairs).

Optional `start` and `end` are explicit `[x,y]` percentage endpoints. Without
them a link follows the from/to equipment centres, preserving earlier behavior.
After endpoint edits in the route editor, those explicit endpoints stay fixed
when equipment moves. The `from`/`to` IDs still determine sensor association and
visibility; no entities or electrical measurements are changed by route edits.

The JSON form is under **Advanced connections**; leave an empty list if you do
not need extra measured links. The separate legacy `vehicle_packs` JSON form
is hidden because the catalogue is the normal pack workflow; existing arrays
are preserved and remain available through HA's YAML editor.

## Energy-line coordinate editor

Choose **Energy lines — coordinates and waypoints**, then select one of:

- A native energy path: stored in `scene.flows`.
- A Solar/Home/battery/Grid label leader: stored in `scene.leaders`.
- An existing extra measured link: stored in `connections`.

Start/end points cannot be removed. Intermediate points can be added/removed.
Main routes/leaders use scene coordinates, while extra links use 0–100%.
The small SVG is a schematic preview; the HA card preview shows the route over
the actual house. Edit existing endpoints to match your manually placed artwork.

Straight SVG routes are decoded without changing saved data on opening.
Curves and complex paths remain read-only until **Convert this curve to editable
waypoints** is chosen. This samples nine points and replaces the curve with
straight segments; it is an approximation, not lossless curve editing. You can
cancel the HA card editor to discard an unsaved conversion.
Advanced JSON remains available to preserve/edit exact curves and control points.

Simply editing labels, opening these menus or selecting a route does not replace
existing curves, move artwork, create links, or redistribute energy readings.

Positive power runs from start to end; negative power reverses it.
`multiplier: -1` flips the device's sign convention. Unknown/missing/invalid
readings stop that link's animation, not display it as zero.
Supported units for separate equipment: W/kW/MW; Wh/kWh/MWh; SOC in %.

Use actual link measurements, not inverter AC power for a battery cable.
No per-device split of plant-level readings is calculated.

## Vehicle artwork

Two supported options:

A **direct pack folder** can also be selected in the editor through
`vehicle_image_directory`, `vehicle_image_layout` (`flat` or `day-night`) and
`vehicle_image_extension` (`png` default, `webp`, `jpg`, `avif`). This takes
precedence over the two selector-based options below; clear the direct folder
to restore their behavior.

1. `vehicle_packs`: list of `id`, `name`, `image`, optional `image_night` and
   `weather_images`. Use `vehicle_pack` or `vehicle_artwork_entity` to choose.
2. `vehicle_artwork_directory` plus `vehicle_artwork_entity` for existing
   per-pack weather folders. The selector state is the folder name. Spaces are
   URL-encoded; path separators and traversal names are rejected.

`vehicle_frame: canvas` (default) matches legacy full-scene transparent overlays.
For tightly cropped artwork use `vehicle_frame: cropped` and position/size it
with `scene.vehicle`. Visibility retains native `car_shown` behavior; the native
`car_plugged_entity` still gates actual charger-flow animation.

No vehicle/house files are bundled. The shared equipment defaults load relative
to this project's module, without upstream GitHub image requests.

## Migration from the 0.1 prototype

Schema 1 is rejected explicitly; there is no silent, lossy conversion.

1. Use `schema_version: 2`.
2. Map `plant.solar_power` → `entities.pv_power`;
   `plant.home_power` → `entities.home_power`;
   `plant.daily_solar_energy` → `entities.daily_pv_energy`.
   Grid power/counter keys and `battery_soc` map to their native equivalents.
3. `weather_entity` → `entities.weather`.
4. Native scene size uses `scene.photo`, not `scene.aspect_ratio`.
5. Equipment/extra connections remain percentage-based, but coordinates need
   reviewing against the restored scene. An empty equipment list displays the
   original primary inverter/battery instead of the prototype's neutral icons.
6. Add local house/vehicle references; refresh the browser after code updates.

The owner's test dashboard was migrated separately. Its private configuration
is not included in the repository or release ZIP.
