# Manually uploaded image packs

No companion integration, upload endpoint or restart is needed. The card does
not browse server directories: upload files using your normal HA file access,
then register the pack in the local catalogue and use **Choose an installed
image pack** in the editor. Direct/legacy folder URLs remain supported in HA's
YAML editor but are no longer duplicated in the ordinary menu.

## Standard for new packs

Use this structure (inside your HA configuration directory):

```text
www/image/solar-packs/
  catalog.json
  houses/
    my-house/
      sunny-day.webp
      clear-night.webp
      cloudy-day.webp
      cloudy-night.webp
      ...
  cars/
    my-car/
      sunny-day.webp
      clear-night.webp
      cloudy-day.webp
      cloudy-night.webp
      ...
```

On the development installation the configuration directory is `/homeassistant/`;
many HA file editors call it `/config/`. The public URL prefix is `/local/`.

Standard: **genuine WebP, one flat folder, lowercase hyphenated filenames**.
House master: 1676 × 941 for the current scene preset. Car master: tightly
cropped 1024 × 1024 with genuine alpha, using Cropped vehicle alignment.
Legacy PNG/JPG/AVIF files and separate day/night folders remain supported.
No existing files are automatically converted or renamed.

See [copyable house/car generation prompts](image-prompts.md), also included
directly in the card editor.

## Catalogue chooser

Copy/adapt [the example catalogue](../examples/image-pack-catalog.json) into
`www/image/solar-packs/catalog.json`. Add an entry for every uploaded pack,
with `id`, `kind` (`house` or `car`), `name`, `directory` (URL ending `/`),
`layout` and `format`. For cars also set `frame` (`cropped` or `canvas`).
Legacy packs can be registered using their existing paths without moving them.

Open **Choose an installed image pack**, then **Load/refresh installed packs**.
Selecting an entry applies the folder, naming layout and file format together.
House selection clears explicit house images which would override the folder.
Car selection clears explicit car image URLs, while preserving visibility rules.

The chooser uses a **static local index**, not directory listing, filesystem
access or an upload service. A newly uploaded folder will not appear until it
has a catalogue entry. The catalogue URL can be changed in Image pack catalogue setup;
only same-origin `/local/… .json` URLs are accepted.

The local catalogue contains `_instructions`, `_example_house` and
`_example_car`. Copy an example into `packs`, change its details, save and
refresh. Those metadata fields are not selectable packs. The distributed
example also includes instructions. Do not add JSON comments/trailing commas.

For example, `config/www/image/my-house/` becomes `/local/image/my-house/`.
Folder names are case-sensitive. Prefer simple hyphenated names; encode spaces
as `%20` in URLs. `/config/image/` is **not** served as `/local/image/`.

## House pack

Choose **House pack folder URL**, **naming layout**, and **file format**.
Leave the default/day and night image URL fields blank to use the weather pack.

Two naming layouts are supported:

| Weather/time | Flat folder | Separate day/night folders |
| --- | --- | --- |
| Clear day | `sunny-day.webp` | `day/sunny.webp` |
| Clear night | `clear-night.webp` | `night/clear-night.webp` |
| Cloudy day | `cloudy-day.webp` | `day/cloudy.webp` |
| Cloudy night | `cloudy-night.webp` | `night/cloudy.webp` |
| Rainy day | `rainy-day.webp` | `day/rainy.webp` |
| Rainy night | `rainy-night.webp` | `night/rainy.webp` |

Replace `.webp` with the selected `.jpg`, `.png` or `.avif` extension.
Other supported conditions are drizzle, exceptional, fog, hail, lightning,
lightning-rainy, partlycloudy, pouring, snowy, snowy-rainy, windy, windy-variant.
These use the same naming rule as cloudy/rainy.

Use identical dimensions and composition across all variants. The original
geometry preset uses a 1676 × 941 scene; other compositions are allowed, but you
must adjust equipment, labels and line routes separately.

The inherited house-image fallback tries cloudy for the current day/night,
then the transparent placeholder. Including clear and cloudy variants is
recommended. Not all 30 files are mandatory.

## Car pack

Choose **Car pack folder URL** pointing directly at its image files, plus
the naming layout and format. It uses exactly the same filename rules.
This direct folder takes precedence over existing selector-based packs;
clear it to return to the selector/legacy parent-folder configuration.

Choose **Full-scene transparent overlay** for images already aligned to an
entire house scene. Choose **Cropped vehicle** for tightly cropped transparent
artwork, and set its placement in `scene.vehicle`.

PNG/WebP/AVIF support transparency; JPEG does not. House files can be JPEG.
Vehicle visibility still follows the card's `car_shown`/charger configuration:
choosing a pack does not force a disconnected car to appear.

At present, a failed car file hides the vehicle; it does not search for a
cloudy/default variant. Include the weather variants you need.

## What uploading does not do

- Does not automatically reposition equipment/energy lines to fit a new house.
- Does not generate weather variants or remove a car already baked into a house.
- Does not upload files to GitHub or include them in release packages.
- Does not create an HA helper or change charger/heating/device states.

House images should contain no vehicle if you want independently selectable
car packs. Upload your own packs outside the software's installation folder,
so deleting/upgrading the card cannot delete them.

Files under `www/` should be considered publicly reachable through `/local/`.
Do not upload private information or imagery you are not willing to expose.
