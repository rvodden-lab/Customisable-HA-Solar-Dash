import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normaliseCatalog, applyCatalogPack, loadCatalog, catalogUrl } from "../src/pack-catalog.js";
import { PACK_FILENAMES, HOUSE_IMAGE_PROMPT, CAR_IMAGE_PROMPT, STORAGE_GUIDE } from "../src/image-pack-help.js";
const house = { id: "house", kind: "house", name: "My house", directory: "/local/image/house/", layout: "day-night", format: "jpg" };
const car = { id: "car", kind: "car", name: "My car", directory: "/local/image/car/", layout: "flat", format: "webp", frame: "cropped" };

test("catalogue accepts legacy image packs without renaming or conversion", () => {
  const entries = normaliseCatalog({ version: 1, packs: [house, car] });
  assert.equal(entries[0].format, "jpg");
  assert.equal(entries[1].format, "webp");
});
test("catalogue chooser applies all house fields and clears conflicting explicit images", () => {
  const config = { scene: { image: "/local/old.png", weather_images: { "rainy-day": "/old" }, inverter: { x: 90 } }, entities: { pv_power: "sensor.pv" } };
  const next = applyCatalogPack(config, house);
  assert.equal(next.scene.image, "");
  assert.deepEqual(next.scene.weather_images, {});
  assert.equal(next.scene.weather_layout, "day-night");
  assert.equal(next.scene.weather_extension, "jpg");
  assert.equal(next.scene.inverter.x, 90);
  assert.equal(next.entities.pv_power, "sensor.pv");
  assert.equal(config.scene.image, "/local/old.png");
});
test("car selection clears explicit URLs but never changes visibility/charging behavior", () => {
  const next = applyCatalogPack({ car_image: "/old.png", car_image_night: "/night.png", car_shown: "auto", car_plugged_entity: "binary_sensor.plugged" }, car);
  assert.equal(next.car_image, "");
  assert.equal(next.vehicle_frame, "cropped");
  assert.equal(next.vehicle_image_directory, car.directory);
  assert.equal(next.car_shown, "auto");
  assert.equal(next.car_plugged_entity, "binary_sensor.plugged");
});
test("catalogue fetch URLs stay on local HA origin", () => {
  for (const url of ["https://example.invalid/catalog.json", "//example.invalid/catalog.json", "/local/../catalog.json", "/local/catalog.json?token=x"]) {
    assert.throws(() => catalogUrl(url));
  }
});
test("malformed catalogues fail before options are offered", () => {
  for (const data of [
    { version: 2, packs: [] }, { version: 1, packs: [house, house] },
    { version: 1, packs: [{ ...house, directory: "https://example.invalid/" }] },
    { version: 1, packs: [{ ...house, format: "html" }] },
    { version: 1, packs: [{ ...house, layout: "unknown" }] },
  ]) assert.throws(() => normaliseCatalog(data));
});
test("catalogue loading is read-only and enforces bounded local JSON", async () => {
  let request;
  const result = await loadCatalog("/local/test.json", async (url, options) => {
    request = { url, options };
    return { ok: true, headers: new Headers(), text: async () => JSON.stringify({ version: 1, packs: [house] }) };
  });
  assert.equal(result[0].name, house.name);
  assert.equal(request.options.credentials, "same-origin");
  assert.equal(request.options.method, undefined);
  await assert.rejects(loadCatalog("/local/test.json", async () => ({ ok: false, status: 404 })), /404/);
  await assert.rejects(loadCatalog("/local/test.json", async () => ({ ok: true, headers: new Headers({ "content-length": "999999" }) })), /256 KiB/);
});
test("standard has thirty unique weather filenames and both prompts include them", () => {
  assert.equal(PACK_FILENAMES.length, 30);
  assert.equal(new Set(PACK_FILENAMES).size, 30);
  for (const name of PACK_FILENAMES) {
    assert.match(name, /^[a-z-]+\.webp$/);
    assert.ok(HOUSE_IMAGE_PROMPT.includes(name));
    assert.ok(CAR_IMAGE_PROMPT.includes(name));
  }
  assert.ok(STORAGE_GUIDE.includes("houses/<pack-name>/"));
  assert.ok(STORAGE_GUIDE.includes("cars/<pack-name>/"));
  assert.ok(HOUSE_IMAGE_PROMPT.includes("do not merely rename"));
  assert.ok(CAR_IMAGE_PROMPT.includes("genuine alpha"));
});
test("downloaded example contains generic entries, not household demo paths", () => {
  const example = JSON.parse(readFileSync(new URL("../examples/image-pack-catalog.json", import.meta.url)));
  assert.equal(normaliseCatalog(example).length, 2);
  assert.ok(!JSON.stringify(example).includes("solar-demo-packs"));
  assert.ok(Array.isArray(example._instructions) && example._instructions.some((line) => line.includes("packs")));
});
