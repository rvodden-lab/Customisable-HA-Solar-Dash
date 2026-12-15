import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Only the pure layout/configuration exports are exercised in Node.
globalThis.HTMLElement ??= class {};
const { normaliseRestored, makeLayout, houseImage, weatherFile, packImage, ENTITY_KEYS } = await import("../src/restored-config.js");

test("restored configuration uses schema 2, preserves native mapping names", () => {
  const config = normaliseRestored({ entities: { pv_power: "sensor.solar", ac_charger_total_energy: false } });
  assert.equal(config.schema_version, 2);
  assert.equal(config.entities.pv_power, "sensor.solar");
  assert.equal(config.entities.ac_charger_total_energy, false);
  assert.throws(() => normaliseRestored({ schema_version: 1 }), /schema_version/);
});
test("layout geometry is isolated between cards", () => {
  const a = makeLayout({ flows: { homeFlow: "M1 2 L3 4" }, inverter: { x: 120 } });
  const b = makeLayout({});
  assert.equal(a.EQUIPMENT.inverter.x, 120);
  assert.equal(b.EQUIPMENT.inverter.x, 265);
  assert.notEqual(a.FLOWS.homeFlow, b.FLOWS.homeFlow);
  a.READINGS.home[0] = 0;
  assert.equal(b.READINGS.home[0], 292);
});
test("image data and individual sensor arrays do not leak between configurations", () => {
  const a = normaliseRestored({ scene: { image: "/local/example.png" }, equipment: [{ id: "i1", type: "inverter", entities: { power: "sensor.i1" } }] });
  const b = normaliseRestored({});
  assert.equal(a.scene.image, "/local/example.png");
  assert.equal(b.scene.image, "");
  assert.equal(b.equipment.length, 0);
});
test("house image sources are supplied by the user, with correct legacy weather filenames", () => {
  assert.equal(houseImage({}, "sunny", true), "");
  assert.equal(houseImage({ weather_directory: "/local/test/" }, "clear-night", false), "/local/test/clear-night.webp");
  assert.equal(houseImage({ image: "/local/default.webp", image_night: "/local/night.webp" }, "cloudy", false), "/local/night.webp");
  assert.equal(weatherFile("unsupported", true), "cloudy-day");
});
test("house pictures default to fill, can opt into fit, and reject unknown modes", () => {
  assert.equal(normaliseRestored({}).scene.image_fit, "fill");
  assert.equal(normaliseRestored({ scene: { image_fit: "fit" } }).scene.image_fit, "fit");
  assert.throws(() => normaliseRestored({ scene: { image_fit: "stretch" } }), /image_fit/);
});
test("native routes, dimensions and reading positions reject malformed input", () => {
  assert.throws(() => makeLayout({ flows: { homeFlow: 'M0 0" onload="bad' } }), /SVG path/);
  assert.throws(() => makeLayout({ flows: { madeUpFlow: "M0 0 L1 1" } }), /Unknown native flow/);
  assert.throws(() => makeLayout({ photo: { width: -3 } }), /photo.width/);
  assert.throws(() => makeLayout({ readings: { home: [10, 20, "left"] } }), /top\/bottom/);
});
test("both manual folder conventions resolve day and night without renaming images", () => {
  assert.equal(packImage("/local/demo/", "cloudy", true, "flat", "png"), "/local/demo/cloudy-day.png");
  assert.equal(packImage("/local/demo/", "clear-night", false, "flat", "png"), "/local/demo/clear-night.png");
  assert.equal(packImage("/local/demo/", "cloudy", true, "day-night", "jpg"), "/local/demo/day/cloudy.jpg");
  assert.equal(packImage("/local/demo/", "cloudy", false, "day-night", "jpg"), "/local/demo/night/cloudy.jpg");
  assert.equal(packImage("/local/demo/", "sunny", true, "day-night", "jpg"), "/local/demo/day/sunny.jpg");
  assert.equal(packImage("/local/demo/", "clear-night", false, "day-night", "jpg"), "/local/demo/night/clear-night.jpg");
  assert.equal(packImage("/local/demo/", "unknown", true, "day-night", "jpg"), "/local/demo/day/cloudy.jpg");
});
test("house folder choices and formats round-trip without affecting geometry", () => {
  const config = normaliseRestored({ scene: { weather_directory: "/local/demo/", weather_layout: "day-night", weather_extension: "jpg" } });
  assert.equal(houseImage(config.scene, "rainy", false), "/local/demo/night/rainy.jpg");
  assert.equal(makeLayout(config.scene).EQUIPMENT.inverter.x, 265);
});
test("invalid folder layout, extension and URLs are rejected", () => {
  assert.throws(() => normaliseRestored({ scene: { weather_layout: "madeup" } }), /weather_layout/);
  assert.throws(() => normaliseRestored({ vehicle_image_extension: "html" }), /extension/);
  assert.throws(() => normaliseRestored({ vehicle_image_directory: "/local/demo" }), /end with/);
  assert.throws(() => normaliseRestored({ vehicle_image_directory: "javascript:alert(1)" }), /Images must/);
});
test("dimension changes update the scene and protected range", () => {
  const layout = makeLayout({ photo: { width: 1000, height: 600, top: 0, bottom: 0 } });
  assert.equal(layout.SCENE.width, 1000);
  assert.equal(layout.SCENE.height, 600);
  assert.deepEqual(layout.SCENE.keep, [0, 1000]);
});
test("all inherited entity mappings remain selectable, including history/statistics", () => {
  assert.ok(ENTITY_KEYS.includes("stat_grid_import"));
  assert.ok(ENTITY_KEYS.includes("stat_battery_discharge"));
  assert.ok(ENTITY_KEYS.includes("solar_forecast_today"));
  assert.throws(() => normaliseRestored({ entities: { unknown_key: "sensor.x" } }), /Unknown entity/);
});
test("derivative retains attribution but no embedded images, private paths or registration of original card", () => {
  const source = readFileSync(new URL("../src/sigenergy-base.js", import.meta.url), "utf8");
  assert.ok(source.includes("Copyright 2025-2026 Jean-Yves Avenard"));
  assert.ok(source.includes("DERIVATIVE FILE"));
  for (const forbidden of ["base64,", "/local/", "raw.githubusercontent.com", "customElements.define("]) {
    assert.ok(!source.includes(forbidden), forbidden);
  }
  assert.ok(source.includes("_loadGridHistory"));
  assert.ok(source.includes("_loadView"));
  assert.ok(source.includes("recorder/statistics_during_period"));
});
