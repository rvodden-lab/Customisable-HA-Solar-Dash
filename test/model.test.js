import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  defaultConfig, normaliseConfig, readNumber, formatValue, connectionPath,
  connectionPower, equipmentImage, selectImage, imageUrl, isDay, isVisible,
} from "../src/model.js";

const state = (value, unit) => ({ state: value, attributes: { unit_of_measurement: unit } });
const hass = { states: {
  "sensor.watts": state("250", "W"), "sensor.kw": state("-2.5", "kW"),
  "sensor.mw": state("1.2", "MW"), "sensor.wh": state("1250", "Wh"),
  "sensor.kwh": state("8.5", "kWh"), "sensor.mwh": state("0.025", "MWh"),
  "sensor.soc": state("82.5", "%"),
} };
test("neutral preset validates without selecting any household entities", () => {
  const config = normaliseConfig(defaultConfig());
  assert.equal(config.schema_version, 1);
  assert.equal(config.equipment.length, 5);
  assert.deepEqual(config.plant, {});
  assert.ok(config.connections.every((line) => line.power_entity === ""));
  assert.ok(config.equipment.every((item) => Object.keys(item.entities).length === 0));
});
test("normalisation does not mutate the caller's configuration", () => {
  const config = defaultConfig(), before = JSON.stringify(config);
  normaliseConfig(config);
  assert.equal(JSON.stringify(config), before);
});
test("normalisation is idempotent", () => {
  const config = normaliseConfig(defaultConfig());
  assert.deepEqual(normaliseConfig(config), config);
});
test("schema versions are explicitly gated", () => {
  assert.throws(() => normaliseConfig({ schema_version: 2 }), /schema_version/);
});
test("duplicate equipment and connection IDs fail", () => {
  const config = defaultConfig();
  config.equipment.push(config.equipment[0]);
  assert.throws(() => normaliseConfig(config), /Duplicate equipment/);
  const second = defaultConfig();
  second.connections.push(second.connections[0]);
  assert.throws(() => normaliseConfig(second), /Duplicate connections/);
});
test("unknown equipment types and dangling/self connections fail", () => {
  const config = defaultConfig();
  config.equipment[0].type = "unknown";
  assert.throws(() => normaliseConfig(config), /Unknown equipment/);
  const second = defaultConfig();
  second.connections[0].to = "missing";
  assert.throws(() => normaliseConfig(second), /different equipment/);
  second.connections[0].to = second.connections[0].from;
  assert.throws(() => normaliseConfig(second), /different equipment/);
});
test("coordinates and numeric fields are validated rather than silently coerced", () => {
  for (const value of [-1, 101, Infinity, "50"]) {
    const config = defaultConfig();
    config.equipment[0].x = value;
    assert.throws(() => normaliseConfig(config), /must be a number/);
  }
});
test("SVG injection via connection colours/waypoints is rejected", () => {
  const config = defaultConfig();
  config.connections[0].color = "red; stroke:url(https://example.invalid)";
  assert.throws(() => normaliseConfig(config), /hex colour/);
  config.connections[0].color = "#ff0099";
  config.connections[0].points = [["0 L999 999", 2]];
  assert.throws(() => normaliseConfig(config), /Waypoint/);
});
test("entity mappings accept full entity IDs and clearing, reject arbitrary values", () => {
  assert.equal(normaliseConfig({ plant: { solar_power: "sensor.kw" } }).plant.solar_power, "sensor.kw");
  assert.equal(normaliseConfig({ plant: { solar_power: null } }).plant.solar_power, "");
  assert.throws(() => normaliseConfig({ plant: { solar_power: "invalid" } }), /full entity/);
  assert.throws(() => normaliseConfig({ plant: { toString: "sensor.kw" } }), /Unknown plant/);
});
test("power units are normalised to W, including signed readings", () => {
  assert.equal(readNumber(hass, "sensor.watts", "power"), 250);
  assert.equal(readNumber(hass, "sensor.kw", "power"), -2500);
  assert.equal(readNumber(hass, "sensor.mw", "power"), 1200000);
});
test("energy and capacity are normalised to kWh", () => {
  assert.equal(readNumber(hass, "sensor.wh", "energy"), 1.25);
  assert.equal(readNumber(hass, "sensor.kwh", "capacity"), 8.5);
  assert.equal(readNumber(hass, "sensor.mwh", "capacity"), 25);
});
test("SOC must have percent units and lie within 0–100", () => {
  assert.equal(readNumber(hass, "sensor.soc", "soc"), 82.5);
  assert.equal(readNumber({ states: { s: state("101", "%") } }, "s", "soc"), null);
  assert.equal(readNumber({ states: { s: state("0.5", "") } }, "s", "soc"), null);
});
test("unknown/unavailable/empty/null/non-numeric states never become zero", () => {
  for (const value of ["unknown", "unavailable", "none", "", " ", "abc", "Infinity", null, false]) {
    assert.equal(readNumber({ states: { s: state(value, "W") } }, "s", "power"), null, String(value));
  }
  assert.equal(readNumber(hass, "sensor.missing", "power"), null);
});
test("unsupported measurement units are reported as missing, not guessed", () => {
  for (const unit of ["", undefined, "A", "V", "watts"]) {
    assert.equal(readNumber({ states: { s: state("5", unit) } }, "s", "power"), null);
  }
});
test("connection power uses only the mapped link with explicit sign reversal", () => {
  const config = defaultConfig();
  config.connections[0].power_entity = "sensor.kw";
  config.connections[0].multiplier = -1;
  const line = normaliseConfig(config).connections[0];
  assert.equal(connectionPower(hass, line), 2500);
  assert.equal(connectionPower(hass, normaliseConfig(defaultConfig()).connections[0]), null);
});
test("waypoints become a bounded SVG path between equipment centres", () => {
  const config = normaliseConfig(defaultConfig());
  assert.equal(connectionPath(config.connections[0], config.equipment), "M600 150 L600 480 L280 480");
});
test("image URLs cannot use executable/file/data schemes or raw spaces", () => {
  for (const url of ["javascript:alert(1)", "data:image/svg+xml,x", "file:///x", "//host/x", "/local/a b.png"]) {
    assert.throws(() => imageUrl(url), /Images must|Image URLs/);
  }
  for (const url of ["/local/a%20b.webp", "https://example.invalid/a.png", "./assets/x.svg"]) {
    assert.equal(imageUrl(url), url);
  }
});
test("image selection has weather, night, default fallback order", () => {
  const images = { image: "/day", image_night: "/night", weather_images: { "rainy-night": "/wet" } };
  assert.equal(selectImage(images, false, "rainy"), "/wet");
  assert.equal(selectImage(images, false, "snowy"), "/night");
  assert.equal(selectImage(images, true, "snowy"), "/day");
  assert.equal(selectImage({ image: "/day" }, false, "snowy"), "/day");
});
test("vehicle packs can be selected dynamically and fall back to a fixed pack", () => {
  const config = normaliseConfig({
    vehicle_packs: [
      { id: "first", image: "/local/first.png" },
      { id: "second", image: "/local/second.png" },
    ],
    equipment: [{
      id: "vehicle", type: "vehicle", vehicle_pack: "first", vehicle_pack_entity: "input_select.pack",
    }],
  });
  const item = config.equipment[0];
  assert.equal(equipmentImage(item, config, { states: { "input_select.pack": { state: "second" } } }), "/local/second.png");
  assert.equal(equipmentImage(item, config, { states: { "input_select.pack": { state: "unavailable" } } }), "/local/first.png");
});
test("undefined fixed vehicle packs are rejected", () => {
  assert.throws(() => normaliseConfig({ equipment: [{ id: "v", type: "vehicle", vehicle_pack: "absent" }] }), /not defined/);
});
test("visibility requires on; missing sensor fails closed", () => {
  const item = { visible_entity: "binary_sensor.plugged" };
  assert.equal(isVisible(item, { states: { "binary_sensor.plugged": { state: "on" } } }), true);
  assert.equal(isVisible(item, { states: { "binary_sensor.plugged": { state: "off" } } }), false);
  assert.equal(isVisible(item, { states: {} }), false);
  assert.equal(isVisible({}, { states: {} }), true);
});
test("day/night has a stable default", () => {
  assert.equal(isDay({ states: {} }), true);
  assert.equal(isDay({ states: { "sun.sun": { state: "below_horizon" } } }), false);
});
test("multiple inverters and batteries retain independent mappings and plant totals", () => {
  const config = normaliseConfig({
    plant: { solar_power: "sensor.watts" },
    equipment: [
      { id: "i1", type: "inverter", entities: { power: "sensor.kw" } },
      { id: "i2", type: "inverter", entities: { power: "sensor.mw" } },
      { id: "b1", type: "battery", entities: { soc: "sensor.soc" } },
      { id: "b2", type: "battery", entities: {} },
    ],
  });
  assert.equal(config.plant.solar_power, "sensor.watts");
  assert.equal(config.equipment[1].entities.power, "sensor.mw");
  assert.deepEqual(config.equipment[3].entities, {});
  assert.equal(formatValue(readNumber(hass, config.plant.solar_power, "power"), "power"), "250 W");
});
test("runtime equipment folder contains no house or vehicle packs", () => {
  const files = readdirSync(new URL("../assets/equipment/", import.meta.url));
  assert.deepEqual(files.filter((name) => /\.(svg|png|webp|avif)$/.test(name)).sort(),
    ["charger.svg", "sigen-battery.svg", "sigen-inverter.svg"]);
  const entry = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  assert.ok(!entry.includes("raw.githubusercontent.com"));
});
