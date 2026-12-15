# Create your own image packs

These prompts are also available, with Copy buttons, in the card editor under
**Image pack storage, standard and AI generation prompts**.
The card does not submit them or upload any photographs.

## Storage and standard

```text
Recommended standard for NEW packs:
• House files: config/www/image/solar-packs/houses/<pack-name>/
• Car files: config/www/image/solar-packs/cars/<pack-name>/
• In this mounted environment config/ is /homeassistant/.
• Corresponding URLs: /local/image/solar-packs/houses/<pack-name>/ and /local/image/solar-packs/cars/<pack-name>/
• Use one flat folder, genuine .webp files, lowercase hyphenated names.
• House: 1676 × 941 pixels for the current scene preset, same camera/composition in every image.
• Car: tightly cropped 1024 × 1024 transparent artwork; choose Cropped vehicle and position it separately.
• Existing PNG/JPG packs and day/night subfolders remain supported—do not just rename their extensions.
• Register packs in config/www/image/solar-packs/catalog.json, then press Load/refresh installed packs.
• The catalogue is a list you maintain, not an unrestricted filesystem browser. A catalogue entry can reference a legacy folder elsewhere under www/.
• Upload/extract files manually; do not put packs inside the card's software folder or a Git repository.
• Files in www/ are publicly reachable through /local/; remove identifying people, addresses and number plates.
• New house/car choices do not reposition equipment or energy lines and do not force vehicle visibility.
• Your photo is not uploaded to an LLM by this card. Copy a prompt below and submit a photo yourself only if you choose.
```

## House prompt

Upload a photograph to an image-capable LLM yourself, then paste:

```text
I want a house artwork pack for a Home Assistant solar dashboard. I am supplying a photograph of my house as a reference. Please edit that reference, rather than invent a different building.

First create ONE clean sunny-day reference image for my approval. Preserve the exact architecture, windows, roof, driveway, perspective, camera position, framing and visible roof-mounted solar panels. Do not add new rooms, windows, garages or equipment. Remove people, readable house numbers/addresses, licence plates and ALL vehicles. Leave the vehicle parking area empty. Remove wall-mounted inverter/battery/charger equipment that the dashboard will draw separately. Do not add text, labels, watermarks, readings or energy-flow lines.

Target canvas: 1676 × 941 pixels, photorealistic. If your tools cannot produce that size directly, use a consistent 16:9 master; resize/crop the approved master ONCE, then keep that composition for every variant. Do not shift, warp, zoom or regenerate the building between images.

After I approve the reference, make day/night and weather EDITS of that SAME image. Geometry and every object must remain pixel-aligned. Change only lighting, sky and plausible weather effects. Night versions should have consistent warm window/porch lighting. Keep equipment/label areas legible, even in rain, fog and snow. 'exceptional' should be an unusual dramatic sky without damaging or changing the house. 'windy-variant' is a second windy treatment, not a different camera angle.

Export separate image files, NOT a contact sheet or a collage. Preferred format: actual WebP, high quality, same dimensions in every file. If genuine WebP encoding is unavailable, provide actual PNGs and clearly state that they need conversion using an image tool—do not merely rename PNG/JPG bytes to .webp.

Use exactly these final WebP filenames after genuine conversion:
sunny-day.webp
clear-night.webp
cloudy-day.webp
cloudy-night.webp
drizzle-day.webp
drizzle-night.webp
exceptional-day.webp
exceptional-night.webp
fog-day.webp
fog-night.webp
hail-day.webp
hail-night.webp
lightning-day.webp
lightning-night.webp
lightning-rainy-day.webp
lightning-rainy-night.webp
partlycloudy-day.webp
partlycloudy-night.webp
pouring-day.webp
pouring-night.webp
rainy-day.webp
rainy-night.webp
snowy-day.webp
snowy-night.webp
snowy-rainy-day.webp
snowy-rainy-night.webp
windy-day.webp
windy-night.webp
windy-variant-day.webp
windy-variant-night.webp

If you can create downloadable files/ZIPs, package the individual files in one flat folder with those names. If not, say so and generate individual variants in manageable batches; do not claim to have produced a ZIP or files you cannot attach. Start with the single sunny-day reference and wait for approval.
```

## Car prompt

```text
Create a matching CAR-ONLY artwork pack for a Home Assistant solar dashboard. I will provide a vehicle reference photo, and optionally a house image for perspective/lighting guidance. Preserve the actual vehicle model, colour, proportions and identifying design features.

First produce ONE sunny-day vehicle reference for approval. Use a rear three-quarter view suitable for a driveway scene (or the specific view I request). The house is a perspective reference ONLY: do not draw any house, driveway, sky, scenery, people, charger, cables, text or energy lines. Use genuine alpha transparency outside the car; do not draw a checkerboard to imitate transparency. Remove readable licence-plate text. A subtle contact shadow may be included on transparent pixels, without an opaque rectangular background.

Use a 1024 × 1024 canvas and tightly cropped car composition with a small transparent margin. Keep exactly the same vehicle position, scale, orientation and bounding box in every variant. Generate lighting/weather EDITS of the approved reference, not differently positioned cars. Restrict weather effects to the vehicle/reflections: do not fill the transparent background with rain, fog or snow. Keep the full canvas size identical for all variants.

Export separate high-quality WebP images with alpha transparency, NOT a contact sheet. If your tool cannot genuinely encode transparent WebP, output real transparent PNGs and state that a proper image conversion is required. Never rename a file extension to pretend conversion. If alpha transparency is unavailable, tell me before generating a fake background.

Use exactly these final WebP filenames after genuine conversion:
sunny-day.webp
clear-night.webp
cloudy-day.webp
cloudy-night.webp
drizzle-day.webp
drizzle-night.webp
exceptional-day.webp
exceptional-night.webp
fog-day.webp
fog-night.webp
hail-day.webp
hail-night.webp
lightning-day.webp
lightning-night.webp
lightning-rainy-day.webp
lightning-rainy-night.webp
partlycloudy-day.webp
partlycloudy-night.webp
pouring-day.webp
pouring-night.webp
rainy-day.webp
rainy-night.webp
snowy-day.webp
snowy-night.webp
snowy-rainy-day.webp
snowy-rainy-night.webp
windy-day.webp
windy-night.webp
windy-variant-day.webp
windy-variant-night.webp

If supported, provide the files in a ZIP containing a single flat folder. If not, explain the limitation and generate manageable batches; do not claim to attach files you cannot create. The dashboard will use Cropped vehicle alignment; I will position the car separately. Start with the single sunny-day reference and wait for approval.
```

## Quality check before installing

- Ask for one master reference first and approve it.
- Use images you own or have permission to use. Consider photo-provider privacy.
- Inspect every variant for geometry drift and changed windows/roof/vehicle position.
- Check actual file encoding; changing a filename extension is not conversion.
- Verify alpha transparency for cars (not a painted checkerboard).
- Check dimensions and exact case-sensitive filenames.
- Do not assume a model can create a ZIP, 30 files or WebP unless its tools support it.
- Register the actual folder/layout/format in your local catalogue after uploading.
- Choosing an image pack does not reposition equipment and energy lines.

Full standard filename list:

```text
sunny-day.webp
clear-night.webp
cloudy-day.webp
cloudy-night.webp
drizzle-day.webp
drizzle-night.webp
exceptional-day.webp
exceptional-night.webp
fog-day.webp
fog-night.webp
hail-day.webp
hail-night.webp
lightning-day.webp
lightning-night.webp
lightning-rainy-day.webp
lightning-rainy-night.webp
partlycloudy-day.webp
partlycloudy-night.webp
pouring-day.webp
pouring-night.webp
rainy-day.webp
rainy-night.webp
snowy-day.webp
snowy-night.webp
snowy-rainy-day.webp
snowy-rainy-night.webp
windy-day.webp
windy-night.webp
windy-variant-day.webp
windy-variant-night.webp
```
