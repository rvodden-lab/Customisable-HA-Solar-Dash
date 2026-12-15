// SPDX-License-Identifier: Apache-2.0
import { makeLayout } from "./restored-config.js";

export function primaryEquipmentBox(scene, kind) {
  const layout = makeLayout(scene);
  const box = kind === "charger"
    ? {
      x: layout.ARTWORK["charger_day.png"].at[0],
      y: layout.PHOTO.top + layout.ARTWORK["charger_day.png"].at[1],
      width: layout.ARTWORK["charger_day.png"].size[0],
      height: layout.ARTWORK["charger_day.png"].size[1],
    }
    : layout.EQUIPMENT[kind];
  return {
    x: box.x, y: box.y, width: box.width, height: box.height,
    image: scene[kind]?.image ?? "",
  };
}
export function updatePrimaryEquipment(config, kind, fields) {
  return {
    ...config,
    scene: { ...config.scene, [kind]: { ...config.scene[kind], ...fields } },
  };
}
export function primaryLabel(scene, kind) {
  const layout = makeLayout(scene);
  if (kind === "charger") return { x: layout.charger_label?.x ?? 1256, y: layout.charger_label?.y ?? 710 };
  const [x, y, edge] = layout.READINGS[kind];
  return { x, y, edge };
}
export function updatePrimaryLabel(config, kind, fields) {
  if (kind === "charger") return {
    ...config, scene: { ...config.scene, charger_label: { ...config.scene.charger_label, x: fields.x, y: fields.y } },
  };
  return {
    ...config,
    scene: { ...config.scene, readings: { ...config.scene.readings, [kind]: [fields.x, fields.y, fields.edge] } },
  };
}
export const extraLabel = (item) => ({ label_x: item.label_x ?? item.x, label_y: item.label_y ?? item.y + item.height / 2 });
export const NATIVE_ROUTES = {
  solarFlow: "Solar — first segment", solarLink: "Solar — inverter link",
  inverterFlow: "Inverter — gateway", batteryFlow: "Battery link", homeFlow: "Home",
  gridFlow: "Grid", acFlow: "Car charger", carChargeFlow: "Charger — vehicle",
  "leader:0": "Solar label leader", "leader:1": "Home label leader",
  "leader:2": "Battery label leader", "leader:3": "Grid label leader",
};
export function nativeRoute(scene, id) {
  const layout = makeLayout(scene);
  return id.startsWith("leader:") ? layout.LEADERS[Number(id.slice(7))] : layout.FLOWS[id];
}
export function pointsPath(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > 102) throw new Error("A route needs 2–102 points");
  return points.map((point, index) => {
    if (!Array.isArray(point) || point.length !== 2 || point.some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 10000)) {
      throw new Error("Route points must contain finite non-negative numeric x/y coordinates");
    }
    return `${index ? "L" : "M"}${Math.round(point[0] * 1000) / 1000} ${Math.round(point[1] * 1000) / 1000}`;
  }).join(" ");
}
// Only decode open straight paths. Curves/closed/multiple-subpath routes stay
// untouched until the user explicitly chooses conversion in the browser.
export function straightPoints(d) {
  const token = /[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
  const tokens = d.match(token);
  if (!tokens || d.replace(token, "").replace(/[\s,]/g, "")) return null;
  let index = 0, command, x = 0, y = 0;
  const points = [];
  while (index < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[index])) command = tokens[index++];
    if (!command || !/^[MLHVmlhv]$/.test(command) || (!points.length && !/^[Mm]$/.test(command))) return null;
    if (/^[Mm]$/.test(command) && points.length) return null;
    const count = /^[HhVv]$/.test(command) ? 1 : 2;
    const values = tokens.slice(index, index + count);
    if (values.length !== count || values.some((value) => /^[a-zA-Z]$/.test(value))) return null;
    const numbers = values.map(Number);
    if (numbers.some((value) => !Number.isFinite(value))) return null;
    const relative = command === command.toLowerCase();
    if (/^[Hh]$/.test(command)) x = numbers[0] + (relative ? x : 0);
    else if (/^[Vv]$/.test(command)) y = numbers[0] + (relative ? y : 0);
    else { x = numbers[0] + (relative ? x : 0); y = numbers[1] + (relative ? y : 0); }
    points.push([x, y]); index += count;
    if (/^[Mm]$/.test(command)) command = relative ? "l" : "L";
  }
  return points.length >= 2 ? points : null;
}
export function updateNativeRoute(config, id, points) {
  if (!Object.hasOwn(NATIVE_ROUTES, id)) throw new Error("Unknown native route");
  const d = pointsPath(points);
  if (id.startsWith("leader:")) {
    const leaders = [...makeLayout(config.scene).LEADERS]; leaders[Number(id.slice(7))] = d;
    return { ...config, scene: { ...config.scene, leaders } };
  }
  return { ...config, scene: { ...config.scene, flows: { ...config.scene.flows, [id]: d } } };
}
export function connectionPoints(config, id) {
  const line = config.connections.find((item) => item.id === id);
  if (!line) throw new Error("Unknown extra connection");
  const from = config.equipment.find((item) => item.id === line.from), to = config.equipment.find((item) => item.id === line.to);
  return [line.start ?? [from.x, from.y], ...line.points, line.end ?? [to.x, to.y]].map((point) => [...point]);
}
export function updateConnectionPoints(config, id, points) {
  pointsPath(points);
  if (points.some((point) => point.some((value) => value > 100))) throw new Error("Extra connection coordinates are percentages, 0–100");
  if (!config.connections.some((line) => line.id === id)) throw new Error("Unknown extra connection");
  return {
    ...config, connections: config.connections.map((line) => line.id === id ? {
      ...line, start: [...points[0]], end: [...points.at(-1)], points: points.slice(1, -1).map((point) => [...point]),
    } : line),
  };
}
export function layoutPrompt(config) {
  const layout = makeLayout(config.scene);
  const scene = {
    ...config.scene, photo: layout.PHOTO,
    inverter: primaryEquipmentBox(config.scene, "inverter"),
    battery: primaryEquipmentBox(config.scene, "battery"),
    charger: primaryEquipmentBox(config.scene, "charger"),
    readings: Object.fromEntries(["pv", "home", "battery", "grid"].map((key) => [key, layout.READINGS[key]])),
    flows: layout.FLOWS, leaders: layout.LEADERS,
  };
  return `Help me arrange the PRIMARY scene in a Home Assistant solar dashboard. I will attach a screenshot of the dashboard and describe where I want equipment, labels and energy lines.

Return ONLY a complete, valid JSON SCENE object, ready to paste into Advanced layout. No Markdown fences, comments, ellipses, YAML, HTML or JavaScript.

The current scene is ${layout.SCENE.width} pixels wide and ${layout.SCENE.height} pixels high. Origin is top-left, x increases rightwards and y increases downwards. Primary equipment x/y refer to the TOP-LEFT of its artwork box. Width/height use the SAME SCENE COORDINATES. Reading anchors are [x, y, "top" or "bottom"].

Use simple valid SVG numeric path commands for flows and leaders. Existing flow IDs must remain unchanged: solarFlow, solarLink, inverterFlow, batteryFlow, homeFlow, gridFlow, acFlow, carChargeFlow. Leaders must remain an array of FOUR paths in solar/home/battery/grid order. Keep primary routes attached to the chosen equipment locations; allow enough space for labels. Preserve image URLs, pack settings, dimensions and every other non-layout field unless I explicitly request changes. Never invent sensor IDs or calculate energy flows.

Additional equipment is NOT configured here: its separate position forms and Advanced connections use PERCENTAGE coordinates, with equipment x/y at their CENTRES. Do not mix those percentages into this primary scene JSON. Do not add equipment or connection arrays to the scene object.

If the screenshot or my desired positions are unclear, ask questions BEFORE returning replacement JSON. Do not claim to have applied changes to Home Assistant.

Current full scene JSON (review local image references before sharing):
${JSON.stringify(scene, null, 2)}`;
}
