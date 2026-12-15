import test from "node:test";
import assert from "node:assert/strict";
globalThis.HTMLElement ??= class {};
const { primaryEquipmentBox, updatePrimaryEquipment, layoutPrompt } = await import("../src/editor-geometry.js");
const { normaliseRestored, makeLayout } = await import("../src/restored-config.js");

test("primary controls expose the real native equipment coordinate defaults", () => {
  assert.equal(primaryEquipmentBox({}, "inverter").x, 265);
  assert.equal(primaryEquipmentBox({}, "battery").width, 96);
  const charger = primaryEquipmentBox({}, "charger");
  assert.equal(charger.x, 1188);
  assert.equal(charger.y, 671.33);
});
test("charger controls preserve scene and compatibility fields", () => {
  const original = normaliseRestored({
    scene: { weather_directory: "/local/test/", charger: { width: 75 } },
    vehicle_packs: [{ id: "legacy", image: "/local/car.png" }],
    entities: { pv_power: "sensor.solar" },
  });
  const updated = normaliseRestored(updatePrimaryEquipment(original, "charger", { image: "/local/custom-charger.webp", x: 500, y: 700 }));
  const layout = makeLayout(updated.scene);
  assert.equal(layout.ARTWORK["charger_day.png"].href, "/local/custom-charger.webp");
  assert.equal(layout.PHOTO.top + layout.ARTWORK["charger_day.png"].at[1], 700);
  assert.equal(updated.scene.charger.width, 75);
  assert.equal(updated.scene.weather_directory, "/local/test/");
  assert.equal(updated.vehicle_packs[0].id, "legacy");
  assert.equal(original.scene.charger.x, undefined);
});
test("layout prompt contains complete defaults and coordinate instructions, not entity IDs", () => {
  const config = normaliseRestored({ entities: { pv_power: "sensor.private_solar" }, scene: { charger: { x: 123 } } });
  const prompt = layoutPrompt(config);
  assert.ok(prompt.includes("1676 pixels wide and 943 pixels high"));
  assert.ok(prompt.includes("TOP-LEFT"));
  assert.ok(prompt.includes("PERCENTAGE"));
  assert.ok(prompt.includes('"x": 123'));
  assert.ok(prompt.includes("solarLink"));
  assert.ok(!prompt.includes("sensor.private_solar"));
  const json = prompt.slice(prompt.indexOf("\n{") + 1);
  assert.doesNotThrow(() => makeLayout(JSON.parse(json)));
});
