// SPDX-License-Identifier: Apache-2.0
// Pure scene geometry. No sensor values, device control, or stored-path mutation.
// An absolutely positioned reading container can have BOTH top and bottom set
// by responsive CSS. Its bounding box then includes empty space, not just text.
export function sceneElementBox(element, planeRect, scene, contentOnly = false) {
  if (!element || !planeRect.width || !planeRect.height) return null;
  const elements = contentOnly ? [...element.children].filter((child) => child.textContent?.trim()) : [element];
  const rects = elements.map((child) => child.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  if (!rects.length) return null;
  const left = Math.min(...rects.map((r) => r.left)), top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right)), bottom = Math.max(...rects.map((r) => r.bottom));
  return {
    x: (left - planeRect.left) * scene.width / planeRect.width,
    y: (top - planeRect.top) * scene.height / planeRect.height,
    width: (right - left) * scene.width / planeRect.width,
    height: (bottom - top) * scene.height / planeRect.height,
  };
}
const mid = (box) => [box.x + box.width / 2, box.y + box.height / 2];
const same = (a, b) => Math.abs(a[0] - b[0]) < .001 && Math.abs(a[1] - b[1]) < .001;
const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const inflate = (b, gap) => ({ x: b.x - gap, y: b.y - gap, width: b.width + 2 * gap, height: b.height + 2 * gap });
const inside = ([x, y], b) => x > b.x + .001 && x < b.x + b.width - .001 && y > b.y + .001 && y < b.y + b.height - .001;
const blocked = (a, b, boxes) => boxes.some((r) => {
  if (inside(a, r) || inside(b, r)) return true;
  return a[0] === b[0]
    ? a[0] > r.x + .001 && a[0] < r.x + r.width - .001 && Math.max(a[1], b[1]) > r.y + .001 && Math.min(a[1], b[1]) < r.y + r.height - .001
    : a[1] > r.y + .001 && a[1] < r.y + r.height - .001 && Math.max(a[0], b[0]) > r.x + .001 && Math.min(a[0], b[0]) < r.x + r.width - .001;
});
export function simplify(points) {
  const result = [];
  for (const point of points) {
    if (result.length && same(result.at(-1), point)) continue;
    while (result.length > 1) {
      const a = result.at(-2), b = result.at(-1);
      // Remove only points lying BETWEEN their neighbours (not U-turns).
      if (((a[0] === b[0] && b[0] === point[0]) || (a[1] === b[1] && b[1] === point[1])) &&
          distance(a, b) + distance(b, point) === distance(a, point)) result.pop();
      else break;
    }
    result.push(point);
  }
  return result;
}
export function routePath(points) {
  const clean = simplify(points);
  if (clean.length === 1) clean.push([...clean[0]]);
  return clean.map(([x, y], i) => `${i ? "L" : "M"}${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join(" ");
}
function ports(box, gap) {
  const [x, y] = mid(box);
  return [
    [[box.x, y], [box.x - gap, y]],
    [[box.x + box.width, y], [box.x + box.width + gap, y]],
    [[x, box.y], [x, box.y - gap]],
    [[x, box.y + box.height], [x, box.y + box.height + gap]],
  ];
}
// A small rectilinear visibility grid, with a bend penalty. Route around artwork
// and reading boxes rather than through their centres.
function gridRoute(start, end, boxes) {
  const xs = [...new Set([start[0], end[0], ...boxes.flatMap((b) => [b.x, b.x + b.width])])].sort((a, b) => a - b);
  const ys = [...new Set([start[1], end[1], ...boxes.flatMap((b) => [b.y, b.y + b.height])])].sort((a, b) => a - b);
  const key = (x, y, axis) => `${x},${y},${axis}`;
  const first = { x: xs.indexOf(start[0]), y: ys.indexOf(start[1]), axis: "", cost: 0, points: [start] };
  const queue = [first], best = new Map();
  while (queue.length) {
    queue.sort((a, b) => b.cost - a.cost);
    const current = queue.pop(), a = [xs[current.x], ys[current.y]];
    if (same(a, end)) return { points: current.points, cost: current.cost };
    if (current.cost > (best.get(key(current.x, current.y, current.axis)) ?? Infinity)) continue;
    for (const [dx, dy, axis] of [[1, 0, "h"], [-1, 0, "h"], [0, 1, "v"], [0, -1, "v"]]) {
      const x = current.x + dx, y = current.y + dy;
      if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue;
      const b = [xs[x], ys[y]];
      if (blocked(a, b, boxes)) continue;
      const cost = current.cost + distance(a, b) + (current.axis && current.axis !== axis ? 24 : 0);
      const id = key(x, y, axis);
      if (cost >= (best.get(id) ?? Infinity)) continue;
      best.set(id, cost);
      queue.push({ x, y, axis, cost, points: [...current.points, b] });
    }
  }
  return null;
}
export function autoRoute(from, to, obstacles = [], gap = 12) {
  if (from.width && from.height && to.width && to.height &&
      from.x < to.x + to.width && from.x + from.width > to.x &&
      from.y < to.y + to.height && from.y + from.height > to.y) return null;
  const boxes = [...new Set([from, to, ...obstacles])].map((b) => inflate(b, gap));
  let best;
  for (const [start, a] of ports(from, gap)) {
    if (blocked(start, a, [to, ...obstacles.filter((box) => box !== from && box !== to)])) continue;
    for (const [end, b] of ports(to, gap)) {
      if (blocked(b, end, [from, ...obstacles.filter((box) => box !== from && box !== to)])) continue;
      const path = gridRoute(a, b, boxes);
      if (!path) continue;
      const cost = path.cost + distance(start, a) + distance(b, end);
      if (!best || cost < best.cost) best = { points: simplify([start, ...path.points, end]), cost };
    }
  }
  // Overlapping boxes have no clean edge-to-edge route; do not invent a cable
  // through them. The caller can display a warning until the layout is separated.
  return best?.points ?? null;
}
const pointBox = ([x, y]) => ({ x, y, width: 0, height: 0 });
function split(points) {
  const total = points.slice(1).reduce((n, p, i) => n + distance(points[i], p), 0);
  let travelled = 0;
  for (let i = 1; i < points.length; i++) {
    const length = distance(points[i - 1], points[i]);
    if (travelled + length >= total / 2 && length) {
      const t = (total / 2 - travelled) / length, a = points[i - 1], b = points[i];
      const join = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      return [points.slice(0, i).concat([join]), [join, ...points.slice(i)]];
    }
    travelled += length;
  }
  return [points, [points.at(-1), points.at(-1)]];
}
export function automaticScene(layout, measured = {}, options = {}) {
  const art = layout.ARTWORK["charger_day.png"];
  const boxes = {
    inverter: layout.EQUIPMENT.inverter, battery: layout.EQUIPMENT.battery,
    charger: { x: art.at[0], y: layout.PHOTO.top + art.at[1], width: art.size[0], height: art.size[1] },
    vehicle: layout.vehicle ?? { x: layout.CAR_FRAME.at[0], y: layout.PHOTO.top + layout.CAR_FRAME.at[1], width: layout.CAR_FRAME.size[0], height: layout.CAR_FRAME.size[1] },
  };
  for (const kind of ["pv", "home", "grid"]) {
    const [x, y, edge] = layout.READINGS[kind];
    boxes[kind] = { x, y: edge === "bottom" ? y - 65 : y, width: 120, height: 65 };
  }
  Object.assign(boxes, measured);
  const inverter = boxes.inverter;
  if (options.battery === false) delete boxes.battery;
  if (options.vehicle === false) delete boxes.vehicle;
  // The native engine uses a common electrical junction after the inverter.
  // Position it relative to the inverter, never at the old background coordinates.
  const centre = mid(inverter);
  const left = mid(boxes.home)[0] < centre[0];
  let junction = [left ? inverter.x - 45 : inverter.x + inverter.width + 45, centre[1]];
  const obstacles = Object.values(boxes);
  // If the preferred junction lands in another box, use a clear side instead.
  for (const candidate of [junction, [centre[0], inverter.y - 45], [centre[0], inverter.y + inverter.height + 45]]) {
    if (!obstacles.some((b) => inside(candidate, inflate(b, 12)))) { junction = candidate; break; }
  }
  const flows = {}, warnings = [];
  const wire = (id, from, to) => {
    const points = autoRoute(from, to, obstacles);
    if (!points) { warnings.push(id); flows[id] = "M0 0 L0 0"; return null; }
    flows[id] = routePath(points); return points;
  };
  const solar = wire("solarFlow", boxes.pv, inverter);
  if (solar) {
    const [first, last] = split(solar);
    flows.solarFlow = routePath(first); flows.solarLink = routePath(last);
  } else flows.solarLink = "M0 0 L0 0";
  const gateway = pointBox(junction);
  wire("inverterFlow", inverter, gateway);
  wire("homeFlow", gateway, boxes.home);
  wire("gridFlow", gateway, boxes.grid);
  if (boxes.battery) wire("batteryFlow", inverter, boxes.battery);
  wire("acFlow", gateway, boxes.charger);
  if (boxes.vehicle) wire("carChargeFlow", boxes.charger, boxes.vehicle);
  // Power lines now terminate at the markers themselves, so their old leaders
  // must not remain hanging over unrelated areas of the background.
  const leaders = Array(4).fill("M0 0 L0 0");
  if (boxes.battery && measured.batteryLabel) {
    const points = autoRoute(boxes.battery, measured.batteryLabel, obstacles);
    if (points) leaders[2] = routePath(points);
  }
  return { flows, leaders, warnings };
}
