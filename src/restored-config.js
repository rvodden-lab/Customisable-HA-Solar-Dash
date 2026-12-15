// SPDX-License-Identifier: Apache-2.0
import { BASE_LAYOUT, DEFAULT_ENTITIES } from "./sigenergy-base.js";
import { normaliseConfig as normaliseEquipment, imageUrl, selectImage } from "./model.js";
import { catalogUrl } from "./pack-catalog.js";
import { automaticScene } from "./auto-routing.js";

export const RESTORED_VERSION = "0.3.0-beta.1";
const clone = (value) => JSON.parse(JSON.stringify(value));
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const finite = (value, min, max, label) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${label} must be a number from ${min} to ${max}`);
  }
  return value;
};
const path = (value) => {
  if (typeof value !== "string" || !/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\s-]+$/.test(value) || value.length > 4000) {
    throw new Error("Routes must contain only SVG path commands and numeric coordinates");
  }
  return value;
};
const entity = (value, label) => {
  if (!value) return "";
  if (typeof value !== "string" || !/^[a-z_]+\.[a-z0-9_]+$/.test(value)) throw new Error(`${label} must be an entity ID`);
  return value;
};
export function imageSettings(value = {}) {
  if (!object(value)) throw new Error("Image settings must be a mapping");
  const result = { ...value, image: imageUrl(value.image), image_night: imageUrl(value.image_night), weather_images: {} };
  if (value.weather_images !== undefined && !object(value.weather_images)) throw new Error("weather_images must be a mapping");
  for (const [key, url] of Object.entries(value.weather_images ?? {})) {
    if (!/^[a-z-]+-(day|night)$/.test(key)) throw new Error("Weather image keys must look like rainy-day");
    result.weather_images[key] = imageUrl(url);
  }
  if (value.weather_directory) {
    result.weather_directory = imageUrl(value.weather_directory);
    if (!result.weather_directory.endsWith("/")) throw new Error("weather_directory must end with /");
  }
  if (value.weather_extension !== undefined && !["webp", "png", "avif", "jpg"].includes(value.weather_extension)) {
    throw new Error("Unsupported weather image extension");
  }
  if (value.weather_layout !== undefined && !["flat", "day-night"].includes(value.weather_layout)) {
    throw new Error("weather_layout must be flat or day-night");
  }
  return result;
}
export function normaliseRestored(input = {}) {
  if (!object(input)) throw new Error("Configuration must be a mapping");
  if (input.schema_version !== undefined && input.schema_version !== 2) {
    throw new Error("This restored card uses schema_version: 2. See docs/configuration.md to migrate the prototype.");
  }
  const scene = imageSettings(input.scene);
  scene.image_fit = scene.image_fit ?? "fill";
  if (!["fill", "fit"].includes(scene.image_fit)) throw new Error("scene.image_fit must be fill or fit");
  if (input.entities !== undefined && !object(input.entities)) throw new Error("entities must be a mapping");
  const entities = {};
  for (const [key, value] of Object.entries(input.entities ?? {})) {
    if (!Object.hasOwn(DEFAULT_ENTITIES, key)) throw new Error(`Unknown entity key: ${key}`);
    entities[key] = value === false || value === null ? false : entity(value, key);
  }
  const extras = normaliseEquipment({
    equipment: input.equipment, connections: input.connections, vehicle_packs: input.vehicle_packs,
  });
  const config = {
    ...input, type: "custom:customisable-solar-card", schema_version: 2,
    title: input.title ?? "Power", name: input.name ?? "",
    entities, scene, equipment: extras.equipment, connections: extras.connections,
    vehicle_packs: extras.vehicle_packs,
    vehicle_artwork_entity: entity(input.vehicle_artwork_entity, "vehicle_artwork_entity"),
    car_plugged_entity: entity(input.car_plugged_entity, "car_plugged_entity"),
    image_pack_catalog: catalogUrl(input.image_pack_catalog || undefined),
  };
  if (typeof config.title !== "string" || typeof config.name !== "string") throw new Error("Title/name must be text");
  if (input.vehicle_artwork_directory) {
    config.vehicle_artwork_directory = imageUrl(input.vehicle_artwork_directory);
    if (!config.vehicle_artwork_directory.endsWith("/")) throw new Error("vehicle_artwork_directory must end with /");
  }
  if (input.vehicle_image_directory) {
    config.vehicle_image_directory = imageUrl(input.vehicle_image_directory);
    if (!config.vehicle_image_directory.endsWith("/")) throw new Error("vehicle_image_directory must end with /");
  }
  config.vehicle_image_layout = input.vehicle_image_layout ?? "flat";
  config.vehicle_image_extension = input.vehicle_image_extension ?? "png";
  if (!["flat", "day-night"].includes(config.vehicle_image_layout)) throw new Error("vehicle_image_layout must be flat or day-night");
  if (!["webp", "png", "jpg", "avif"].includes(config.vehicle_image_extension)) throw new Error("Unsupported vehicle image extension");
  config.vehicle_frame = input.vehicle_frame ?? "canvas";
  if (!["canvas", "cropped"].includes(config.vehicle_frame)) throw new Error("vehicle_frame must be canvas or cropped");
  if (scene.hide_native_flows !== undefined && typeof scene.hide_native_flows !== "boolean") throw new Error("hide_native_flows must be boolean");
  if (scene.auto_routes !== undefined && typeof scene.auto_routes !== "boolean") throw new Error("auto_routes must be boolean");
  if (scene.replace_equipment !== undefined && typeof scene.replace_equipment !== "boolean") throw new Error("replace_equipment must be boolean");
  // Validate and build the instance layout before any DOM is written.
  makeLayout(scene);
  return config;
}
export function makeLayout(scene = {}) {
  const layout = clone(BASE_LAYOUT);
  if (scene.photo !== undefined) {
    if (!object(scene.photo)) throw new Error("scene.photo must be a mapping");
    for (const [key, value] of Object.entries(scene.photo)) {
      if (!["width", "height", "top", "bottom", "bleed"].includes(key)) throw new Error(`Unknown photo field ${key}`);
      layout.PHOTO[key] = finite(value, ["width", "height"].includes(key) ? 1 : 0, 10000, `photo.${key}`);
    }
    layout.SCENE.width = layout.PHOTO.width;
    layout.SCENE.height = layout.PHOTO.top + layout.PHOTO.height + layout.PHOTO.bottom;
    layout.SCENE.keep = layout.SCENE.keepNarrow = [0, layout.PHOTO.width];
  }
  if (scene.flows !== undefined) {
    if (!object(scene.flows)) throw new Error("scene.flows must be a mapping");
    for (const [key, value] of Object.entries(scene.flows)) {
      if (!Object.hasOwn(layout.FLOWS, key)) throw new Error(`Unknown native flow ${key}`);
      layout.FLOWS[key] = path(value);
    }
  }
  if (scene.leaders !== undefined) {
    if (!Array.isArray(scene.leaders) || scene.leaders.length !== 4) throw new Error("scene.leaders must contain four paths");
    layout.LEADERS = scene.leaders.map(path);
  }
  if (scene.readings !== undefined) {
    if (!object(scene.readings)) throw new Error("scene.readings must be a mapping");
    for (const [key, value] of Object.entries(scene.readings)) {
      if (!["pv", "home", "battery", "grid"].includes(key)) throw new Error(`Unknown reading ${key}`);
      if (!Array.isArray(value) || value.length !== 3 || !["top", "bottom"].includes(value[2])) throw new Error(`${key} must be [x, y, top/bottom]`);
      layout.READINGS[key] = [finite(value[0], 0, layout.SCENE.width, key), finite(value[1], 0, layout.SCENE.height, key), value[2]];
    }
  }
  for (const key of ["inverter", "battery", "charger", "vehicle", "charger_label"]) {
    if (scene[key] === undefined) continue;
    const box = scene[key];
    if (!object(box)) throw new Error(`scene.${key} must be a mapping`);
    const bounds = {};
    for (const field of ["x", "y", "width", "height"]) {
      if (box[field] !== undefined) bounds[field] = finite(box[field], ["width", "height"].includes(field) ? 1 : 0, 10000, `${key}.${field}`);
    }
    if (box.image) bounds.href = imageUrl(box.image);
    if (["inverter", "battery"].includes(key)) Object.assign(layout.EQUIPMENT[key], bounds);
    else if (key === "charger") {
      for (const file of ["charger_day.png", "charger_night.png"]) {
        const art = layout.ARTWORK[file];
        art.at = [bounds.x ?? art.at[0], (bounds.y ?? art.at[1] + layout.PHOTO.top) - layout.PHOTO.top];
        art.size = [bounds.width ?? art.size[0], bounds.height ?? art.size[1]];
        if (bounds.href) art.href = bounds.href;
      }
    } else layout[key] = bounds;
  }
  if (scene.auto_routes) {
    const auto = automaticScene(layout);
    Object.assign(layout.FLOWS, auto.flows);
    layout.LEADERS = auto.leaders;
  }
  return layout;
}
const CONDITIONS = new Set(["cloudy", "drizzle", "exceptional", "fog", "hail", "lightning", "lightning-rainy", "partlycloudy", "pouring", "rainy", "snowy", "snowy-rainy", "windy", "windy-variant"]);
export function weatherFile(condition, day) {
  const state = typeof condition === "string" ? condition.trim().toLowerCase() : "";
  return state === "sunny" || state === "clear-night" ? (day ? "sunny-day" : "clear-night")
    : `${CONDITIONS.has(state) ? state : "cloudy"}-${day ? "day" : "night"}`;
}
export function houseImage(scene, condition, day) {
  const explicit = selectImage(scene, day, condition);
  if (explicit) return explicit;
  return packImage(scene.weather_directory, condition, day, scene.weather_layout, scene.weather_extension ?? "webp");
}
export function packImage(directory, condition, day, layout = "flat", extension = "png") {
  if (!directory) return "";
  const file = weatherFile(condition, day);
  // Separate folders use condition names without a day/night suffix, except
  // "clear-night" which is the standard clear-sky night condition.
  const name = layout === "day-night"
    ? `${day ? "day" : "night"}/${!day && file === "clear-night" ? "clear-night" : file.replace(/-(day|night)$/, "")}`
    : file;
  return `${directory}${name}.${extension}`;
}
export const ENTITY_KEYS = Object.keys(DEFAULT_ENTITIES);
