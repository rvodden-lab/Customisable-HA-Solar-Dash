// SPDX-License-Identifier: Apache-2.0
// Preserved Sigenergy engine + a configurable, instance-isolated scene.
import { SigenergyFlowCard, TRANSPARENT_IMAGE } from "./sigenergy-base.js";
import { normaliseRestored, makeLayout, houseImage, weatherFile, packImage } from "./restored-config.js";
import { automaticScene, autoRoute, routePath, sceneElementBox } from "./auto-routing.js";
import { readNumber, formatValue, equipmentImage, isVisible } from "./model.js";

const ns = "http://www.w3.org/2000/svg";
const safeHtml = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
export class RestoredSolarCard extends SigenergyFlowCard {
  static getStubConfig() {
    return { schema_version: 2, title: "Power", name: "", scene: {}, entities: {}, equipment: [], connections: [], vehicle_packs: [] };
  }
  static getConfigElement() { return document.createElement("customisable-solar-card-editor"); }
  getGridOptions() { return { columns: "full", rows: "auto", min_columns: 6 }; }
  setConfig(input) {
    const config = normaliseRestored(input);
    this._sourceConfig = config;
    this._automaticSignature = null;
    this._automaticGeometry = null;
    this._layout = makeLayout(config.scene);
    // This fork does not ship upstream garage or car artwork.
    const native = {
      ...config, garage: "single",
      title: safeHtml(config.title), name: safeHtml(config.name),
    };
    if (config.pv_strings) native.pv_strings = config.pv_strings.map((item) =>
      typeof item === "string" ? safeHtml(item) : { ...item, name: safeHtml(item.name ?? "") });
    super.setConfig(native);
    if (this._hass) {
      this._update();
      this._updateScene();
      this._updateWeather();
    }
  }
  _placeAt([x, y, edge]) {
    const scene = this._layout.SCENE;
    return `left:${x / scene.width * 100}%;${edge}:${(edge === "top" ? y : scene.height - y) / scene.height * 100}%`;
  }
  _houseImage(condition, day) {
    return houseImage(this._sourceConfig.scene, condition, day) || TRANSPARENT_IMAGE;
  }
  _carHref(index, day) {
    if (index > 0) return null;
    const config = this._sourceConfig;
    if (config.car_image) return day ? config.car_image : config.car_image_night || config.car_image;
    const weather = this._hass?.states[this._ent("weather")]?.state;
    if (config.vehicle_image_directory) {
      return packImage(config.vehicle_image_directory, weather, day, config.vehicle_image_layout, config.vehicle_image_extension);
    }
    const selected = this._hass?.states[config.vehicle_artwork_entity]?.state ?? config.vehicle_pack;
    const pack = config.vehicle_packs.find((item) => item.id === selected)
      ?? config.vehicle_packs.find((item) => item.id === config.vehicle_pack);
    if (pack) return equipmentImage(
      { type: "vehicle", vehicle_pack: pack.id }, { ...config, weather_entity: this._ent("weather") }, this._hass);
    // Legacy full-canvas packs remain on the target installation, never in releases.
    if (config.vehicle_artwork_directory && typeof selected === "string" &&
        selected.trim() && !["unknown", "unavailable", ".", ".."].includes(selected) && !/[\\/]/.test(selected)) {
      return `${config.vehicle_artwork_directory}${encodeURIComponent(selected)}/${weatherFile(weather, day)}.png`;
    }
    return null;
  }
  _showCars() {
    super._showCars();
    const image = this._id("carArt");
    if (!image || !this._sourceConfig) return;
    const box = this._layout.vehicle;
    const canvas = this._sourceConfig.vehicle_frame === "canvas";
    const defaults = canvas
      ? { x: 0, y: 0, width: this._layout.SCENE.width, height: this._layout.SCENE.height }
      : { x: this._layout.CAR_FRAME.at[0], y: this._layout.PHOTO.top + this._layout.CAR_FRAME.at[1], width: this._layout.CAR_FRAME.size[0], height: this._layout.CAR_FRAME.size[1] };
    for (const [key, value] of Object.entries({ ...defaults, ...box })) if (key !== "href") image.setAttribute(key, value);
    image.setAttribute("preserveAspectRatio", "xMidYMid meet");
    if (!this._carHref(0, this._isDay())) image.setAttribute("display", "none");
  }
  _build() {
    super._build();
    const css = document.createElement("style");
    css.textContent = `
      .added-equipment{transform:translate(-50%,0);text-align:center}
      .added-equipment button{font:inherit}
      .added-equipment strong{font-size:clamp(11px,calc(23px * var(--s)),24px)}
      .added-equipment em{font-size:clamp(10px,calc(15px * var(--s)),16px)}
      .scene-warning{padding:6px 0;color:var(--sub);font-size:12px;overflow-wrap:anywhere}
      .auto-routes.compact .wire{vector-effect:non-scaling-stroke;stroke-width:1.5}
      .auto-routes.compact .comet{vector-effect:non-scaling-stroke;stroke-width:1.8}
      .auto-routes.compact .glow{vector-effect:non-scaling-stroke;stroke-width:3}
    `;
    this.root.append(css);
    const plane = this._id("plane"), svg = plane?.querySelector("svg");
    this._extraNodes = [];
    this._extraLines = [];
    if (!plane || !svg) return;
    const { width, height } = this._layout.SCENE;
    if (this._sourceConfig.scene.replace_equipment) {
      for (const id of ["localInverterArt", "localBatteryArt"]) this._id(id)?.setAttribute("display", "none");
      const label = this.root.querySelector(".lower>.node:first-child");
      if (label) label.hidden = true;
    }
    for (const item of this._sourceConfig.equipment) {
      const image = document.createElementNS(ns, "image");
      const x = (item.x - item.width / 2) * width / 100, y = (item.y - item.height / 2) * height / 100;
      for (const [key, value] of Object.entries({
        x, y, width: item.width * width / 100, height: item.height * height / 100,
        preserveAspectRatio: "xMidYMid meet",
        transform: `rotate(${item.rotation} ${item.x * width / 100} ${item.y * height / 100})`,
      })) image.setAttribute(key, value);
      svg.append(image);
      const caption = document.createElement("div");
      caption.className = "node added-equipment";
      caption.style.left = `${item.label_x ?? item.x}%`;
      caption.style.top = `${item.label_y ?? item.y + item.height / 2}%`;
      const button = document.createElement("button");
      const label = document.createElement("small");
      label.textContent = item.name;
      button.append(label);
      const values = Object.entries(item.entities).filter(([, id]) => id).map(([key, id]) => {
        const el = document.createElement(key === "power" ? "strong" : "em");
        button.append(el);
        return { key, id, el };
      });
      button.addEventListener("click", () => this._moreInfo(values[0]?.id));
      caption.append(button);
      plane.append(caption);
      this._extraNodes.push({ item, image, caption, values });
    }
    for (const line of this._sourceConfig.connections) {
      const group = document.createElementNS(ns, "g"), id = `extra_${line.id}`;
      group.id = id;
      group.classList.add("flow");
      const from = this._sourceConfig.equipment.find((item) => item.id === line.from);
      const to = this._sourceConfig.equipment.find((item) => item.id === line.to);
      const points = [line.start ?? [from.x, from.y], ...line.points, line.end ?? [to.x, to.y]];
      let d = points.map(([x, y], index) => `${index ? "L" : "M"}${x * width / 100} ${y * height / 100}`).join(" ");
      if (this._sourceConfig.scene.auto_routes && !line.points.length && !line.start && !line.end) {
        const box = (item) => ({ x: (item.x - item.width / 2) * width / 100, y: (item.y - item.height / 2) * height / 100, width: item.width * width / 100, height: item.height * height / 100 });
        const routed = autoRoute(box(from), box(to), this._sourceConfig.equipment.filter((item) => item !== from && item !== to).map(box));
        d = routed ? routePath(routed) : "M0 0 L0 0";
      }
      const paths = ["wire", "glow", ...Array(5).fill("comet")].map((kind) => {
        const el = document.createElementNS(ns, "path");
        el.setAttribute("class", kind);
        el.setAttribute("d", d);
        if (kind !== "wire") el.style.stroke = line.color;
        group.append(el);
        return el;
      });
      svg.append(group);
      this._flowItems.push({ id, group, wire: paths[0], glow: paths[1], comets: paths.slice(2), length: 0 });
      this._extraLines.push({ line, group, id, from, to });
    }
    this._sceneWarning = document.createElement("div");
    this._sceneWarning.className = "scene-warning";
    this._sceneWarning.hidden = true;
    this.root.querySelector(".frame")?.append(this._sceneWarning);
    this._applySceneOverrides();
    this._updateExtras();
  }
  _fitScene() {
    super._fitScene();
    this._applySceneOverrides();
  }
  _alignChargers(narrow) {
    super._alignChargers(narrow);
    const label = this._layout.charger_label;
    if (label) {
      const el = this._id("chargers");
      if (label.x !== undefined) el.style.left = `${label.x / this._layout.SCENE.width * 100}%`;
      if (label.y !== undefined) el.style.top = `${label.y / this._layout.SCENE.height * 100}%`;
    }
  }
  _applySceneOverrides() {
    if (!this.root || !this._sourceConfig) return;
    const scene = this._sourceConfig.scene;
    this._id("plane")?.classList.toggle("auto-routes", !!scene.auto_routes);
    for (const image of this.root.querySelectorAll(".photo")) {
      image.setAttribute("preserveAspectRatio", scene.image_fit === "fit" ? "xMidYMid meet" : "xMidYMid slice");
    }
    for (const [id, d] of Object.entries(scene.auto_routes ? {} : scene.flows ?? {})) {
      const group = this._id(id);
      if (!group) continue;
      for (const el of group.querySelectorAll("path")) el.setAttribute("d", d);
      const item = this._flowItems.find((flow) => flow.id === id);
      if (item && item.customPath !== d) { item.length = 0; item.customPath = d; this._cycle = null; }
    }
    for (const [id, reading] of Object.entries(scene.readings ?? {})) {
      const el = id === "pv" || id === "home"
        ? this._id(`${id}Button`)?.closest(".lead")
        : this.root.querySelector(id === "battery" ? ".lower>.node:first-child" : ".lower>.node+.node");
      if (el) {
        el.style.top = ""; el.style.bottom = "";
        el.style.cssText += `;${this._placeAt(reading)}`;
        el.style.transform = "none";
      }
    }
    if (scene.leaders && !scene.auto_routes) {
      const leaders = this.root.querySelectorAll(".leader");
      leaders.forEach((leader, index) => {
        const originalIndex = !this.config.battery_present && index >= 2 ? index + 1 : index;
        leader.setAttribute("d", scene.leaders[originalIndex]);
      });
    }
    if (scene.charger_label && this._id("chargers")) this._alignChargers(false);
    if (scene.auto_routes) this._applyAutomaticRoutes();
    for (const id of Object.keys(this._layout.FLOWS)) {
      const group = this._id(id);
      if (group) group.style.display = scene.hide_native_flows ? "none" : "";
    }
  }
  _applyAutomaticRoutes() {
    const plane = this._id("plane"), rect = plane?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    const { width, height } = this._layout.SCENE;
    const box = (element, contentOnly = false) => sceneElementBox(element, rect, { width, height }, contentOnly);
    const measured = {};
    for (const [key, element] of [
      ["pv", this._id("pvButton")], ["home", this._id("homeButton")],
      ["grid", this._id("gridButton")?.closest(".node")],
      ["batteryLabel", this._id("battery")?.closest(".node")],
      ["inverter", this._id("localInverterArt")], ["battery", this._id("localBatteryArt")],
    ]) {
      const bounds = box(element, key === "grid" || key === "batteryLabel");
      if (bounds) measured[key] = bounds;
    }
    // Full-canvas car packs contain transparent padding: use the native vehicle
    // bay as the electrical attachment, not the full canvas bounding rectangle.
    const vehicleVisible = this._id("carArt")?.getAttribute("display") !== "none";
    const signature = JSON.stringify([measured, vehicleVisible, this.config.battery_present, width, height]);
    if (signature !== this._automaticSignature) {
      this._automaticSignature = signature;
      this._automaticGeometry = automaticScene(this._layout, measured, { battery: this.config.battery_present, vehicle: vehicleVisible });
    }
    const auto = this._automaticGeometry;
    for (const [id, d] of Object.entries(auto.flows)) {
      const group = this._id(id);
      if (!group || group.querySelector(".wire")?.getAttribute("d") === d) continue;
      for (const part of group.querySelectorAll("path")) part.setAttribute("d", d);
      const item = this._flowItems?.find((flow) => flow.id === id);
      if (item) { item.length = 0; item.customPath = d; }
      this._cycle = null;
    }
    this.root.querySelectorAll(".leader").forEach((leader, index) => {
      const actualIndex = !this.config.battery_present && index >= 2 ? index + 1 : index;
      leader.setAttribute("d", auto.leaders[actualIndex]);
    });
    if (this._sceneWarning && auto.warnings.length) {
      this._sceneWarning.hidden = false;
      this._sceneWarning.textContent = `Automatic lines need more space between equipment/markers: ${auto.warnings.join(", ")}`;
    }
  }
  _update() {
    super._update();
    this._updateExtras();
  }
  _updateExtras() {
    if (!this._hass || !this._extraNodes) return;
    if (this._sourceConfig.scene.auto_routes) this._applyAutomaticRoutes();
    const warnings = [];
    for (const { item, image, caption, values } of this._extraNodes) {
      const visible = isVisible(item, this._hass);
      image.style.display = visible ? "" : "none";
      caption.hidden = !visible;
      const url = equipmentImage(item, { ...this._sourceConfig, weather_entity: this._ent("weather") }, this._hass);
      if (url) image.setAttribute("href", url);
      else image.removeAttribute("href");
      for (const { key, id, el } of values) {
        const value = readNumber(this._hass, id, key);
        el.textContent = `${key === "soc" ? "SOC · " : key === "capacity" ? "Capacity · " : ""}${formatValue(value, key)}`;
        if (value === null) warnings.push(id);
      }
    }
    for (const { line, group, id, from, to } of this._extraLines) {
      group.style.display = isVisible(from, this._hass) && isVisible(to, this._hass) ? "" : "none";
      const watts = readNumber(this._hass, line.power_entity, "power");
      this._flow(id, watts === null || Math.abs(watts * line.multiplier) <= line.threshold ? null : watts * line.multiplier / 1000);
      if (line.power_entity && watts === null) warnings.push(line.power_entity);
    }
    if (this._sceneWarning) {
      const messages = [];
      if (warnings.length) messages.push(`Missing/unavailable equipment readings or unsupported units: ${[...new Set(warnings)].join(", ")}`);
      if (this._sourceConfig.scene.auto_routes && this._automaticGeometry?.warnings.length) messages.push(`Automatic lines need more space between equipment/markers: ${this._automaticGeometry.warnings.join(", ")}`);
      this._sceneWarning.hidden = !messages.length;
      this._sceneWarning.textContent = messages.join(". ");
    }
  }
}
if (!customElements.get("customisable-solar-card")) customElements.define("customisable-solar-card", RestoredSolarCard);
