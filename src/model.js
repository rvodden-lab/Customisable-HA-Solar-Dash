// SPDX-License-Identifier: Apache-2.0
// Pure configuration and measurement code, shared by the card, editor and tests.
export const VERSION = "0.1.0-dev.1";
export const TYPES = ["solar", "grid", "home", "inverter", "battery", "charger", "vehicle"];
export const PLANT_FIELDS = {
  solar_power: "Solar power",
  home_power: "House power",
  grid_import_power: "Grid import power",
  grid_export_power: "Grid export power",
  battery_soc: "Plant battery state of charge",
  daily_solar_energy: "Solar energy today",
  daily_grid_import_energy: "Grid imported today",
  daily_grid_export_energy: "Grid exported today",
};
export const DEVICE_FIELDS = {
  power: "Power",
  soc: "State of charge",
  capacity: "Rated capacity",
  energy: "Energy counter (optional)",
};
export const EQUIPMENT_IMAGES = {
  inverter: new URL("../assets/equipment/sigen-inverter.svg", import.meta.url).href,
  battery: new URL("../assets/equipment/sigen-battery.svg", import.meta.url).href,
  charger: new URL("../assets/equipment/charger.svg", import.meta.url).href,
};
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const number = (value, min, max, field) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${field} must be a number from ${min} to ${max}`);
  }
  return value;
};
const text = (value, field) => {
  if (typeof value !== "string") throw new Error(`${field} must be text`);
  return value;
};
export function imageUrl(value) {
  if (value === undefined || value === null || value === "") return "";
  text(value, "Image URL");
  if (/[\u0000-\u0020]/.test(value)) throw new Error("Image URLs must not contain spaces; use %20");
  // No data:, javascript:, file: or protocol-relative URLs.
  if (/^\/\//.test(value) || (/^[a-z][a-z\d+.-]*:/i.test(value) && !/^https?:\/\//i.test(value))) {
    throw new Error("Images must use relative paths, /local/ paths or http(s) URLs");
  }
  return value;
}
function entity(value, field) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || !/^[a-z_]+\.[a-z0-9_]+$/.test(value)) {
    throw new Error(`${field} must be a full entity ID`);
  }
  return value;
}
function images(config, field) {
  const result = { image: imageUrl(config.image), image_night: imageUrl(config.image_night) };
  if (config.weather_images !== undefined && !object(config.weather_images)) {
    throw new Error(`${field}.weather_images must be a mapping`);
  }
  result.weather_images = {};
  for (const [key, url] of Object.entries(config.weather_images ?? {})) {
    if (!/^[a-z-]+-(day|night)$/.test(key)) throw new Error(`${field}: invalid weather image key ${key}`);
    result.weather_images[key] = imageUrl(url);
  }
  return result;
}
function bindings(value, fields, field) {
  if (value !== undefined && !object(value)) throw new Error(`${field} must be a mapping`);
  const result = {};
  for (const [key, id] of Object.entries(value ?? {})) {
    if (!Object.hasOwn(fields, key)) throw new Error(`Unknown ${field} key: ${key}`);
    result[key] = entity(id, `${field}.${key}`);
  }
  return result;
}
function list(value, field) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${field} must be a list`);
  if (value.length > 100) throw new Error(`${field} is limited to 100 entries`);
  return value;
}
function identifiedList(value, field) {
  const ids = new Set();
  return list(value, field).map((item) => {
    if (!object(item) || !/^[a-z][a-z0-9_-]*$/.test(item.id ?? "")) {
      throw new Error(`Each ${field} entry needs an id using lowercase letters, digits, _ or -`);
    }
    if (ids.has(item.id)) throw new Error(`Duplicate ${field} id: ${item.id}`);
    ids.add(item.id);
    return item;
  });
}
export function normaliseConfig(input) {
  if (!object(input)) throw new Error("Card configuration must be a mapping");
  if (input.schema_version !== undefined && input.schema_version !== 1) {
    throw new Error("Unsupported schema_version; this version supports 1");
  }
  const scene = input.scene ?? {};
  if (!object(scene)) throw new Error("scene must be a mapping");
  const equipment = identifiedList(input.equipment, "equipment").map((item) => {
    if (!TYPES.includes(item.type)) throw new Error(`Unknown equipment type: ${item.type}`);
    return {
      ...item,
      ...images(item, item.id),
      name: text(item.name ?? item.id, `${item.id}.name`),
      x: number(item.x ?? 50, 0, 100, `${item.id}.x`),
      y: number(item.y ?? 50, 0, 100, `${item.id}.y`),
      width: number(item.width ?? 8, 1, 100, `${item.id}.width`),
      height: number(item.height ?? 12, 1, 100, `${item.id}.height`),
      rotation: number(item.rotation ?? 0, -360, 360, `${item.id}.rotation`),
      ...(item.label_x !== undefined ? { label_x: number(item.label_x, 0, 100, `${item.id}.label_x`) } : {}),
      ...(item.label_y !== undefined ? { label_y: number(item.label_y, 0, 100, `${item.id}.label_y`) } : {}),
      entities: bindings(item.entities, DEVICE_FIELDS, `${item.id}.entities`),
      visible_entity: entity(item.visible_entity, `${item.id}.visible_entity`),
      vehicle_pack_entity: entity(item.vehicle_pack_entity, `${item.id}.vehicle_pack_entity`),
      vehicle_pack: text(item.vehicle_pack ?? "", `${item.id}.vehicle_pack`),
    };
  });
  const ids = new Set(equipment.map((item) => item.id));
  const connections = identifiedList(input.connections, "connections").map((item) => {
    if (!ids.has(item.from) || !ids.has(item.to) || item.from === item.to) {
      throw new Error(`${item.id}: choose two different equipment IDs for from/to`);
    }
    const points = list(item.points, `${item.id}.points`).map((point) => {
      if (!Array.isArray(point) || point.length !== 2) throw new Error(`${item.id}: each waypoint must be [x, y]`);
      return [number(point[0], 0, 100, "Waypoint x"), number(point[1], 0, 100, "Waypoint y")];
    });
    const color = item.color ?? "#21c7af";
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`${item.id}.color must be a six-digit hex colour`);
    return {
      ...item, points, color,
      ...Object.fromEntries(["start", "end"].filter((key) => item[key] !== undefined).map((key) => {
        if (!Array.isArray(item[key]) || item[key].length !== 2) throw new Error(`${item.id}.${key} must be [x, y]`);
        return [key, item[key].map((value) => number(value, 0, 100, `${item.id}.${key}`))];
      })),
      power_entity: entity(item.power_entity, `${item.id}.power_entity`),
      multiplier: number(item.multiplier ?? 1, -1000, 1000, `${item.id}.multiplier`),
      threshold: number(item.threshold ?? 25, 0, 1e9, `${item.id}.threshold`),
    };
  });
  const vehicle_packs = identifiedList(input.vehicle_packs, "vehicle_packs").map((item) => ({
    ...item, ...images(item, item.id), name: text(item.name ?? item.id, `${item.id}.name`),
  }));
  for (const item of equipment) {
    if (item.vehicle_pack && !vehicle_packs.some((pack) => pack.id === item.vehicle_pack)) {
      throw new Error(`${item.id}: vehicle_pack "${item.vehicle_pack}" is not defined`);
    }
  }
  return {
    ...input,
    type: "custom:customisable-solar-card",
    schema_version: 1,
    title: text(input.title ?? "Solar power", "title"),
    weather_entity: entity(input.weather_entity, "weather_entity"),
    plant: bindings(input.plant, PLANT_FIELDS, "plant"),
    scene: {
      ...scene, ...images(scene, "scene"),
      aspect_ratio: number(scene.aspect_ratio ?? 16 / 9, 0.5, 4, "scene.aspect_ratio"),
    },
    equipment, connections, vehicle_packs,
  };
}
export function defaultConfig() {
  return {
    type: "custom:customisable-solar-card", schema_version: 1, title: "Solar power",
    scene: { aspect_ratio: 16 / 9 }, plant: {}, vehicle_packs: [],
    equipment: [
      { id: "solar", type: "solar", name: "Solar", x: 60, y: 15, width: 9, height: 10 },
      { id: "grid", type: "grid", name: "Grid", x: 12, y: 78, width: 8, height: 10 },
      { id: "home", type: "home", name: "Home", x: 38, y: 18, width: 8, height: 10 },
      { id: "inverter_1", type: "inverter", name: "Inverter 1", x: 28, y: 48, width: 6, height: 12 },
      { id: "battery_1", type: "battery", name: "Battery 1", x: 28, y: 72, width: 8, height: 15 },
    ],
    connections: [
      { id: "solar_inverter", from: "solar", to: "inverter_1", points: [[60, 48]] },
      { id: "inverter_home", from: "inverter_1", to: "home", points: [[38, 48]] },
      { id: "grid_inverter", from: "grid", to: "inverter_1", points: [[12, 48]] },
      { id: "inverter_battery", from: "inverter_1", to: "battery_1" },
    ],
  };
}
export function readNumber(hass, id, kind) {
  const state = hass?.states?.[id];
  if (!state || state.state === null || typeof state.state === "boolean" ||
      !String(state.state).trim() || ["unknown", "unavailable", "none"].includes(state.state)) return null;
  const value = Number(state.state);
  if (!Number.isFinite(value)) return null;
  const unit = state.attributes?.unit_of_measurement;
  if (kind === "power") return Object.hasOwn({ W: 1, kW: 1000, MW: 1e6 }, unit)
    ? value * { W: 1, kW: 1000, MW: 1e6 }[unit] : null;
  if (kind === "energy" || kind === "capacity") return Object.hasOwn({ Wh: 0.001, kWh: 1, MWh: 1000 }, unit)
    ? value * { Wh: 0.001, kWh: 1, MWh: 1000 }[unit] : null;
  return unit === "%" && value >= 0 && value <= 100 ? value : null;
}
export function formatValue(value, kind) {
  if (value === null) return "—";
  if (kind === "power") return Math.abs(value) >= 1000 ? `${(value / 1000).toFixed(2)} kW` : `${Math.round(value)} W`;
  return kind === "soc" ? `${value.toFixed(1)}%` : `${value.toFixed(2)} kWh`;
}
export function connectionPower(hass, connection) {
  const value = readNumber(hass, connection.power_entity, "power");
  return value === null ? null : value * connection.multiplier;
}
export function connectionPath(connection, equipment) {
  const start = equipment.find((item) => item.id === connection.from);
  const end = equipment.find((item) => item.id === connection.to);
  return [connection.start ?? [start.x, start.y], ...connection.points, connection.end ?? [end.x, end.y]]
    .map(([x, y], index) => `${index ? "L" : "M"}${x * 10} ${y * 10}`).join(" ");
}
export function isDay(hass) {
  return hass?.states?.["sun.sun"]?.state !== "below_horizon";
}
export function selectImage(imagesConfig, day, weather) {
  return imagesConfig.weather_images?.[`${weather}-${day ? "day" : "night"}`]
    || (!day && imagesConfig.image_night) || imagesConfig.image || "";
}
export function equipmentImage(item, config, hass) {
  const day = isDay(hass), weather = hass?.states?.[config.weather_entity]?.state;
  const selected = hass?.states?.[item.vehicle_pack_entity]?.state ?? item.vehicle_pack;
  const pack = config.vehicle_packs.find((entry) => entry.id === selected)
    ?? config.vehicle_packs.find((entry) => entry.id === item.vehicle_pack);
  return (item.type === "vehicle" && pack && selectImage(pack, day, weather))
    || selectImage(item, day, weather) || EQUIPMENT_IMAGES[item.type] || "";
}
export function isVisible(item, hass) {
  return !item.visible_entity || hass?.states?.[item.visible_entity]?.state === "on";
}
