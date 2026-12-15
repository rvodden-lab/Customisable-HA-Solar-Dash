# Archived prototype configuration reference — schema version 1

Save configuration through the HA card editor/YAML editor. The card never writes
to the repository, uploads images or modifies the source files.

## Top-level configuration

| Key | Meaning |
| --- | --- |
| `type` | `custom:customisable-solar-card` |
| `schema_version` | `1`; unsupported future versions fail rather than being guessed |
| `title` | Card heading |
| `weather_entity` | Optional weather entity for image variants |
| `plant` | Entity mappings for aggregate measurements (below) |
| `scene` | Image options plus `aspect_ratio` (width / height; default 16/9) |
| `equipment` | List of equipment definitions |
| `connections` | List of energy lines |
| `vehicle_packs` | List of user-provided vehicle artwork definitions |

If equipment is absent, it is an empty list. Adding via the card picker provides
a neutral single-inverter preset. Use the example for a larger system.

## Plant mappings

`solar_power`, `home_power`, `grid_import_power`, `grid_export_power`,
`battery_soc`, `daily_solar_energy`, `daily_grid_import_energy`,
`daily_grid_export_energy`.

Each value is an entity ID or an empty string when not configured.
Pick the integration's **plant-level** sensors here.

## Equipment

| Key | Meaning |
| --- | --- |
| `id` | Stable unique ID, lowercase letters/digits/underscore/hyphen, starting with a letter |
| `name` | Display name |
| `type` | `solar`, `grid`, `home`, `inverter`, `battery`, `charger`, `vehicle` |
| `x`, `y` | Centre coordinates, 0–100% of the scene |
| `width`, `height` | Bounding box size, 1–100% of scene width/height |
| `rotation` | Artwork rotation in degrees; captions stay upright |
| `entities` | Optional `power`, `soc`, `capacity`, `energy` entity mappings |
| `image`, `image_night`, `weather_images` | Optional custom artwork (below) |
| `visible_entity` | Optional `binary_sensor`/`input_boolean`; only `on` shows equipment |
| `vehicle_pack` | Default vehicle pack ID |
| `vehicle_pack_entity` | Optional selector whose state names a vehicle pack ID |

Two inverter/battery pairs means **four equipment entries**, each independently
mapped. Add connections between the correct pair. Individual modules within a
battery stack can be shown separately only if actual independent readings exist.

Equipment IDs are stable and not edited by the basic form, to preserve connection
references. To rename an ID, use YAML and update its connections in the same edit.
The form can add/remove equipment; removing it also removes its connections.

Image boxes are centred on x/y; artwork uses `object-fit: contain`. Labels sit
below the box. Keep equipment away from scene edges to avoid clipped labels.
Routes currently connect **centre to centre**, not automatically to image edges:
waypoints can approximate cable paths but endpoint/port editing is future work.

## Connections

| Key | Meaning |
| --- | --- |
| `id` | Unique line ID |
| `from`, `to` | Two distinct equipment IDs |
| `power_entity` | Actual measured power on this link; empty means no animation |
| `multiplier` | After conversion to W: `1` or usually `-1` to reverse sign |
| `threshold` | Animate only above this absolute wattage (default 25 W) |
| `color` | Six-digit hex, such as `#21c7af` |
| `points` | Intermediate `[x, y]` percentage waypoints |

Lines are static wires when no valid measurement exists. No synthetic allocation
or inferred split of plant totals is performed. Lines incident to hidden equipment
are hidden. `prefers-reduced-motion` stops animated movement.

In the form, waypoints are JSON, for example `[[60,48],[28,48]]`.
In YAML, use normal nested block sequences (see example).

## Images and packs

These fields work on the scene, equipment and each vehicle-pack entry:

| Key | Meaning |
| --- | --- |
| `image` | Default image URL |
| `image_night` | Optional night variant; falls back to default |
| `weather_images` | Optional mapping such as `rainy-day` → image URL |

Day/night follows `sun.sun`; when it is absent/unavailable the default is day.
Weather uses the selected weather entity's state. Resolution order:
weather variant → night image → default image.

Each vehicle pack has an `id`, `name` and those image fields. Vehicle equipment
chooses its pack. When the selector names no known pack, the fixed pack is used.
Pack image fallback then uses equipment artwork or a generic HA icon.

An image URL that fails to load falls back to a generic equipment icon; a failed
house image falls back to the neutral background. Network failures do not trigger
an automatic search for other variant files.

Prefer tightly cropped transparent vehicle PNG/WebP images. Old full-canvas
vehicle packs are not automatically cropped or migrated: either prepare cropped
images, or deliberately place the overlay across the full scene.

No personal image packs are shipped. Equipment artwork defaults resolve relative
to the installed module, with no reliance on the original author's GitHub.

## Scope of persistence

Card configuration is stored by HA with the dashboard. Code updates do not reset
it. For backups/transfer use HA's supported dashboard editor/export tools, not
direct access to internal storage. Future schema changes require migrations.

There is no currency, tariff, export-income or billing model in this version.
