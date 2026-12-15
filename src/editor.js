// SPDX-License-Identifier: Apache-2.0
import { normaliseConfig, defaultConfig, TYPES, PLANT_FIELDS, DEVICE_FIELDS } from "./model.js";

const textField = (name, label = name) => ({ name, label, selector: { text: {} } });
const numberField = (name, min, max, step = 1) => ({
  name, selector: { number: { min, max, step, mode: "box" } },
});
const entityField = (name, label = name, domains = ["sensor", "number"]) => ({
  name, label, selector: { entity: { domain: domains } },
});
const choiceField = (name, options) => ({ name, selector: { select: { options, mode: "dropdown" } } });
const clone = (value) => JSON.parse(JSON.stringify(value));
const imageFields = [
  textField("image", "Default image URL"),
  textField("image_night", "Night image URL (optional)"),
  { name: "weather_images_json", label: "Weather images: JSON object (optional)", selector: { text: { multiline: true } } },
];
const imageData = (item) => ({ ...item, weather_images_json: JSON.stringify(item.weather_images ?? {}) });
function decodeImages(data) {
  const result = { ...data, weather_images: JSON.parse(data.weather_images_json || "{}") };
  delete result.weather_images_json;
  return result;
}
export class SolarCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._forms = [];
  }
  async connectedCallback() {
    // Ask a built-in editor to load its form dependencies without registering resources.
    try {
      const helpers = await window.loadCardHelpers?.();
      const tile = helpers?.createCardElement({ type: "tile", entity: "sun.sun" });
      await tile?.constructor.getConfigElement?.();
    } catch {
      // HA may already have loaded ha-form. Never access credentials or internal state.
    }
    if (!this.isConnected) return;
    if (this._error && !customElements.get("ha-form")) {
      this._error.textContent = "Home Assistant's form component is not loaded. Open a built-in card editor once, then reopen this editor; YAML editing remains available.";
    }
  }
  setConfig(config) {
    if (this._config && JSON.stringify(config) === JSON.stringify(this._config)) return;
    this._config = clone(normaliseConfig(config ?? defaultConfig()));
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    for (const form of this._forms) form.hass = hass;
  }
  _commit(candidate) {
    try {
      const config = clone(normaliseConfig(candidate));
      this._error.textContent = "";
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", {
        detail: { config: clone(config) }, bubbles: true, composed: true,
      }));
      return true;
    } catch (error) {
      this._error.textContent = error.message;
      return false;
    }
  }
  _form(parent, schema, data, update) {
    const form = document.createElement("ha-form");
    form.hass = this._hass;
    form.schema = schema;
    form.data = data;
    form.computeLabel = (field) => field.label ?? field.name.replaceAll("_", " ");
    form.addEventListener("value-changed", (event) => {
      event.stopPropagation();
      try {
        if (this._commit(update(event.detail.value))) form.data = event.detail.value;
      }
      catch (error) { this._error.textContent = error.message; }
    });
    parent.append(form);
    this._forms.push(form);
  }
  _section(title, open = false) {
    const section = document.createElement("details");
    section.open = open;
    const summary = document.createElement("summary");
    summary.textContent = title;
    section.append(summary);
    this.shadowRoot.append(section);
    return section;
  }
  _button(parent, label, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", handler);
    parent.append(button);
  }
  _newId(prefix, list) {
    let index = 1;
    while (list.some((item) => item.id === `${prefix}_${index}`)) index++;
    return `${prefix}_${index}`;
  }
  _replace(list, index, value) {
    const candidate = clone(this._config);
    candidate[list][index] = value;
    return candidate;
  }
  _render() {
    this._forms = [];
    const css = document.createElement("style");
    css.textContent = `
      :host{display:block}details{border:1px solid var(--divider-color,#ccc);border-radius:8px;padding:12px;margin:10px 0}
      summary{cursor:pointer;font-weight:600;padding:4px 0}button{margin:10px 8px 4px 0;padding:8px;cursor:pointer}
      .error{color:var(--error-color,#b00020);white-space:pre-wrap}p{line-height:1.5}
    `;
    const intro = document.createElement("p");
    intro.textContent = "Select entities here; enter layout coordinates manually (0–100%). x/y are equipment centres. Positive connection power moves from → to; use multiplier −1 to reverse. No entities are preselected.";
    this._error = document.createElement("p");
    this._error.className = "error";
    this._error.setAttribute("role", "alert");
    this.shadowRoot.replaceChildren(css, intro, this._error);
    const general = this._section("Title and weather", true);
    this._form(general, [
      textField("title"), entityField("weather_entity", "Weather (optional)", ["weather"]),
    ], { title: this._config.title, weather_entity: this._config.weather_entity },
    (data) => ({ ...this._config, ...data }));
    const house = this._section("House image (supplied by this installation)");
    this._form(house, [...imageFields, numberField("aspect_ratio", 0.5, 4, 0.01)],
      imageData(this._config.scene), (data) => ({ ...this._config, scene: decodeImages(data) }));
    const plant = this._section("Plant totals — independent of device readings", true);
    this._form(plant, Object.entries(PLANT_FIELDS).map(([key, label]) => entityField(key, label)),
      this._config.plant, (data) => ({ ...this._config, plant: data }));
    this._config.equipment.forEach((item, index) => {
      const section = this._section(`Equipment: ${item.name} [${item.id}]`);
      const data = {
        ...imageData(item), ...Object.fromEntries(Object.entries(item.entities).map(([key, value]) => [`entity_${key}`, value])),
      };
      this._form(section, [
        textField("name"), choiceField("type", TYPES),
        numberField("x", 0, 100, 0.1), numberField("y", 0, 100, 0.1),
        numberField("width", 1, 100, 0.1), numberField("height", 1, 100, 0.1),
        numberField("rotation", -360, 360, 1), ...imageFields,
        ...Object.entries(DEVICE_FIELDS).map(([key, label]) => entityField(`entity_${key}`, label)),
        entityField("visible_entity", "Visibility binary sensor (optional)", ["binary_sensor", "input_boolean"]),
        textField("vehicle_pack", "Vehicle pack ID (optional; define below)"),
        entityField("vehicle_pack_entity", "Vehicle pack selector (optional; states must match pack IDs)", ["input_select", "select"]),
      ], data, (value) => {
        const updated = { ...item, ...decodeImages(value), entities: {} };
        for (const key of Object.keys(DEVICE_FIELDS)) {
          updated.entities[key] = value[`entity_${key}`] ?? "";
          delete updated[`entity_${key}`];
        }
        return this._replace("equipment", index, updated);
      });
      this._button(section, "Remove equipment and its connections", () => {
        const candidate = clone(this._config);
        candidate.equipment.splice(index, 1);
        candidate.connections = candidate.connections.filter((line) => line.from !== item.id && line.to !== item.id);
        if (this._commit(candidate)) this._render();
      });
    });
    const addEquipment = this._section("Add equipment");
    this._button(addEquipment, "Add inverter / battery / other equipment", () => {
      const candidate = clone(this._config), id = this._newId("equipment", candidate.equipment);
      candidate.equipment.push({ id, name: id, type: "inverter", x: 70, y: 50, width: 6, height: 12 });
      if (this._commit(candidate)) this._render();
    });
    this._config.connections.forEach((line, index) => {
      const section = this._section(`Energy line: ${line.id}`);
      const options = this._config.equipment.map((item) => ({ value: item.id, label: `${item.name} [${item.id}]` }));
      this._form(section, [
        choiceField("from", options), choiceField("to", options),
        entityField("power_entity", "Measured power for this connection"),
        numberField("multiplier", -1000, 1000, 1), numberField("threshold", 0, 1e9, 1),
        textField("color", "Line colour (#rrggbb)"),
        { name: "points_json", label: "Intermediate waypoints: JSON [[x,y], …]", selector: { text: { multiline: true } } },
      ], { ...line, points_json: JSON.stringify(line.points) }, (data) => {
        const updated = { ...data, points: JSON.parse(data.points_json || "[]") };
        delete updated.points_json;
        return this._replace("connections", index, updated);
      });
      this._button(section, "Remove line", () => {
        const candidate = clone(this._config);
        candidate.connections.splice(index, 1);
        if (this._commit(candidate)) this._render();
      });
    });
    const lines = this._section("Add energy line");
    this._button(lines, "Add connection", () => {
      if (this._config.equipment.length < 2) {
        this._error.textContent = "Add at least two equipment entries first.";
        return;
      }
      const candidate = clone(this._config), [from, to] = candidate.equipment;
      candidate.connections.push({ id: this._newId("line", candidate.connections), from: from.id, to: to.id });
      if (this._commit(candidate)) this._render();
    });
    this._config.vehicle_packs.forEach((pack, index) => {
      const section = this._section(`Vehicle pack: ${pack.name} [${pack.id}]`);
      this._form(section, [textField("name"), ...imageFields], imageData(pack),
        (data) => this._replace("vehicle_packs", index, decodeImages(data)));
      this._button(section, "Remove pack and clear its fixed selections", () => {
        const candidate = clone(this._config);
        candidate.vehicle_packs.splice(index, 1);
        candidate.equipment = candidate.equipment.map((item) => ({
          ...item, vehicle_pack: item.vehicle_pack === pack.id ? "" : item.vehicle_pack,
        }));
        if (this._commit(candidate)) this._render();
      });
    });
    const packs = this._section("Add vehicle pack (your images only)");
    this._button(packs, "Add pack", () => {
      const candidate = clone(this._config), id = this._newId("pack", candidate.vehicle_packs);
      candidate.vehicle_packs.push({ id, name: id, image: "" });
      if (this._commit(candidate)) this._render();
    });
  }
}
if (!customElements.get("customisable-solar-card-editor")) {
  customElements.define("customisable-solar-card-editor", SolarCardEditor);
}
