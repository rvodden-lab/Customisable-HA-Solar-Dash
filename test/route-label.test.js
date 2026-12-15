import test from "node:test";
import assert from "node:assert/strict";
globalThis.HTMLElement ??= class {};
const { normaliseRestored, makeLayout } = await import("../src/restored-config.js");
const {
  primaryLabel, updatePrimaryLabel, extraLabel, nativeRoute, straightPoints, pointsPath,
  updateNativeRoute, connectionPoints, updateConnectionPoints,
} = await import("../src/editor-geometry.js");

test("moving native labels preserves equipment, paths, pack settings and entity mappings", () => {
  const config = normaliseRestored({ scene: { inverter: { x: 222 }, weather_directory: "/local/test/" }, entities: { pv_power: "sensor.real" } });
  const before = JSON.stringify(config);
  const updated = normaliseRestored(updatePrimaryLabel(config, "pv", { x: 90, y: 120, edge: "bottom" }));
  assert.deepEqual(updated.scene.readings.pv, [90, 120, "bottom"]);
  assert.equal(updated.scene.inverter.x, 222);
  assert.equal(updated.scene.flows, undefined);
  assert.equal(nativeRoute(updated.scene, "homeFlow"), nativeRoute(config.scene, "homeFlow"));
  assert.equal(updated.entities.pv_power, "sensor.real");
  assert.equal(JSON.stringify(config), before);
});
test("charger labels have independent group coordinates", () => {
  assert.deepEqual(primaryLabel({}, "charger"), { x: 1256, y: 710 });
  const updated = updatePrimaryLabel(normaliseRestored({}), "charger", { x: 500, y: 600 });
  assert.deepEqual(makeLayout(updated.scene).charger_label, { x: 500, y: 600 });
});
test("extra labels follow artwork until an explicit position is set", () => {
  assert.deepEqual(extraLabel({ x: 50, y: 60, height: 10 }), { label_x: 50, label_y: 65 });
  const config = normaliseRestored({ equipment: [{ id: "test", type: "inverter", x: 20, y: 30, label_x: 70, label_y: 80 }] });
  assert.deepEqual(extraLabel(config.equipment[0]), { label_x: 70, label_y: 80 });
  assert.throws(() => normaliseRestored({ equipment: [{ id: "test", type: "inverter", label_x: 101 }] }), /label_x/);
});
test("straight route decoder handles repeated, relative and orthogonal coordinates", () => {
  assert.deepEqual(straightPoints("M10 20 H40 V50 L60 70"), [[10, 20], [40, 20], [40, 50], [60, 70]]);
  assert.deepEqual(straightPoints("m10 20 l5 5 h10 v-2"), [[10, 20], [15, 25], [25, 25], [25, 23]]);
  assert.deepEqual(straightPoints("M0 0 10 20 20 30"), [[0, 0], [10, 20], [20, 30]]);
  assert.deepEqual(straightPoints("M1e1 2e1L3e1 4e1"), [[10, 20], [30, 40]]);
  for (const d of ["M0 0 Q2 2 4 4", "M0 0 C1 2 3 4 5 6", "M0 0L1 1Z", "M0 0M1 1L2 2", "M0", "garbage"]) {
    assert.equal(straightPoints(d), null, d);
  }
});
test("waypoint updates change only the explicitly chosen native route", () => {
  const config = normaliseRestored({ scene: { inverter: { x: 99 } } });
  const oldSolar = nativeRoute(config.scene, "solarFlow");
  const updated = updateNativeRoute(config, "homeFlow", [[10, 20], [30, 40], [50, 60]]);
  assert.equal(updated.scene.flows.homeFlow, "M10 20 L30 40 L50 60");
  assert.equal(nativeRoute(updated.scene, "solarFlow"), oldSolar);
  assert.equal(config.scene.flows, undefined);
  assert.equal(updated.scene.inverter.x, 99);
  assert.throws(() => pointsPath([[0, 0], [NaN, 20]]));
});
test("label leaders are separately editable without replacing their siblings", () => {
  const config = normaliseRestored({});
  const before = [...makeLayout(config.scene).LEADERS];
  const updated = updateNativeRoute(config, "leader:1", [[10, 20], [30, 40]]);
  assert.equal(updated.scene.leaders[1], "M10 20 L30 40");
  assert.equal(updated.scene.leaders[0], before[0]);
  assert.equal(updated.scene.leaders[2], before[2]);
});
test("extra connection endpoints can be edited independently without changing sensors or equipment", () => {
  const config = normaliseRestored({
    equipment: [{ id: "a", type: "inverter", x: 10, y: 20 }, { id: "b", type: "battery", x: 80, y: 90 }],
    connections: [{ id: "link", from: "a", to: "b", power_entity: "sensor.link", multiplier: -1 }],
  });
  assert.deepEqual(connectionPoints(config, "link"), [[10, 20], [80, 90]]);
  const updated = normaliseRestored(updateConnectionPoints(config, "link", [[5, 6], [40, 50], [70, 80]]));
  assert.deepEqual(connectionPoints(updated, "link"), [[5, 6], [40, 50], [70, 80]]);
  assert.equal(updated.connections[0].power_entity, "sensor.link");
  assert.equal(updated.connections[0].multiplier, -1);
  assert.equal(updated.equipment[0].x, 10);
  assert.throws(() => updateConnectionPoints(config, "link", [[0, 0], [101, 50]]), /percentages/);
  assert.throws(() => normaliseRestored({ ...config, connections: [{ ...config.connections[0], start: [1] }] }), /start/);
});
