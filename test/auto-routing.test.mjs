// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { autoRoute, routePath, automaticScene, sceneElementBox } from "../src/auto-routing.js";

globalThis.HTMLElement ??= class {};
const { makeLayout, normaliseRestored } = await import("../src/restored-config.js");
const { BASE_LAYOUT } = await import("../src/sigenergy-base.js");
const scene = {
  inverter: { x: 1500, y: 500, width: 70, height: 84 },
  battery: { x: 1500, y: 686, width: 96, height: 100 },
  charger: { x: 400, y: 550, width: 58, height: 77.35 },
  readings: { pv: [800, 100, "top"], home: [500, 700, "top"], grid: [1500, 20, "top"], battery: [1000, 700, "top"] },
  flows: { solarFlow: "M820 200 L775 359" },
};
const orthogonal = (points) => points.every((p, i) => !i || p[0] === points[i - 1][0] || p[1] === points[i - 1][1]);
test("edge-to-edge route avoids an intervening equipment rectangle", () => {
  const from = { x: 10, y: 100, width: 40, height: 40 }, to = { x: 400, y: 100, width: 40, height: 40 };
  const wall = { x: 150, y: 50, width: 70, height: 140 };
  const points = autoRoute(from, to, [wall]);
  assert(points && orthogonal(points));
  assert(points.some((p) => p[1] < wall.y || p[1] > wall.y + wall.height));
  assert.notDeepEqual(points[0], [30, 120]);
});
test("overlapping equipment produces no misleading cable", () => {
  assert.equal(autoRoute({ x: 0, y: 0, width: 40, height: 40 }, { x: 10, y: 10, width: 40, height: 40 }), null);
});
test("routing is deterministic and does not change its inputs", () => {
  const layout = makeLayout(scene), before = JSON.stringify(layout);
  const a = automaticScene(layout, {}, { vehicle: false });
  assert.deepEqual(a, automaticScene(layout, {}, { vehicle: false }));
  assert.equal(JSON.stringify(layout), before);
  assert.deepEqual(a.warnings, []);
});
test("main routes change when equipment moves", () => {
  const a = automaticScene(makeLayout(scene));
  const b = automaticScene(makeLayout({ ...scene, inverter: { ...scene.inverter, x: 1300 } }));
  for (const id of ["solarLink", "inverterFlow", "batteryFlow", "homeFlow", "gridFlow", "acFlow"]) assert.notEqual(a.flows[id], b.flows[id], id);
});
test("routes follow measured Solar, Home and Grid markers", () => {
  const layout = makeLayout(scene);
  const a = automaticScene(layout);
  for (const [marker, flow] of [["pv", "solarFlow"], ["home", "homeFlow"], ["grid", "gridFlow"]]) {
    const b = automaticScene(layout, { [marker]: { x: 600, y: 300, width: 100, height: 60 } });
    assert.notEqual(a.flows[flow], b.flows[flow], marker);
  }
});
test("battery leader follows its existing marker", () => {
  const auto = automaticScene(makeLayout(scene), { batteryLabel: { x: 1000, y: 700, width: 140, height: 60 } });
  assert.notEqual(auto.leaders[2], "M0 0 L0 0");
});
test("solar native segments join exactly, preserving branch direction", () => {
  const { flows } = automaticScene(makeLayout(scene));
  assert.deepEqual(flows.solarFlow.match(/L([\d.-]+) ([\d.-]+)$/).slice(1), flows.solarLink.match(/^M([\d.-]+) ([\d.-]+)/).slice(1));
});
test("manual routes stay unchanged unless auto routing is explicitly enabled", () => {
  const before = JSON.stringify(BASE_LAYOUT);
  assert.equal(makeLayout(scene).FLOWS.solarFlow, scene.flows.solarFlow);
  assert.equal(makeLayout({ ...scene, auto_routes: false }).FLOWS.solarFlow, scene.flows.solarFlow);
  assert.notEqual(makeLayout({ ...scene, auto_routes: true }).FLOWS.solarFlow, scene.flows.solarFlow);
  assert.equal(JSON.stringify(BASE_LAYOUT), before);
  assert.equal(scene.flows.solarFlow, "M820 200 L775 359");
});
test("no-battery and hidden-vehicle layouts do not generate those routes", () => {
  const { flows } = automaticScene(makeLayout(scene), {}, { battery: false, vehicle: false });
  assert.equal(flows.batteryFlow, undefined);
  assert.equal(flows.carChargeFlow, undefined);
});
test("automatic setting requires a boolean", () => {
  assert.throws(() => normaliseRestored({ scene: { auto_routes: "yes" } }), /boolean/);
});
test("SVG output is finite, numeric and orthogonal", () => {
  const route = autoRoute({ x: 50, y: 50, width: 50, height: 50 }, { x: 300, y: 300, width: 50, height: 50 });
  assert(orthogonal(route));
  assert.match(routePath(route), /^M[0-9 .L-]+$/);
});
test("mobile Grid marker uses visible content, not its stretched container", () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const child = (text, r) => ({ textContent: text, getBoundingClientRect: () => r });
  const marker = {
    getBoundingClientRect: () => rect(355, 194, 36, 212),
    children: [
      child("2.8 kW GRID Importing", rect(355, 194, 36, 43)),
      // A CSS-stretched but empty status element is not an obstacle either.
      child("", rect(355, 237, 36, 169)),
    ],
  };
  const plane = rect(17, 189, 396, 222), scene = { width: 1676, height: 943 };
  const stretched = sceneElementBox(marker, plane, scene);
  const content = sceneElementBox(marker, plane, scene, true);
  assert(stretched.height > 850);
  assert(content.height < 190);
  assert.equal(content.y, stretched.y);
  const layout = makeLayout({
    inverter: { x: 1500, y: 500, width: 70, height: 84 },
    battery: { x: 1500, y: 686, width: 96, height: 100 },
    charger: { x: 400, y: 550, width: 58, height: 77.35 },
    readings: { pv: [800, 100, "top"], home: [500, 700, "top"], grid: [1500, 20, "top"] },
  });
  assert(automaticScene(layout, { grid: stretched }, { vehicle: false }).warnings.length > 0);
  assert.deepEqual(automaticScene(layout, { grid: content }, { vehicle: false }).warnings, []);
});
test("content measurement includes non-empty status and ignores hidden children", () => {
  const marker = { children: [
    { textContent: "Grid", getBoundingClientRect: () => ({ left: 10, top: 10, right: 40, bottom: 30, width: 30, height: 20 }) },
    { textContent: "Importing", getBoundingClientRect: () => ({ left: 10, top: 30, right: 60, bottom: 45, width: 50, height: 15 }) },
    { textContent: "Hidden", getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) },
  ] };
  assert.deepEqual(sceneElementBox(marker, { left: 0, top: 0, width: 100, height: 100 }, { width: 100, height: 100 }, true),
    { x: 10, y: 10, width: 50, height: 35 });
});
