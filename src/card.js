// SPDX-License-Identifier: Apache-2.0
import {
  normaliseConfig, defaultConfig, PLANT_FIELDS, DEVICE_FIELDS, VERSION,
  readNumber, formatValue, connectionPower, connectionPath, equipmentImage,
  selectImage, isDay, isVisible,
} from "./model.js";

const SVG = "http://www.w3.org/2000/svg";
const ICONS = {
  solar: "mdi:solar-power", home: "mdi:home", grid: "mdi:transmission-tower",
  inverter: "mdi:current-ac", battery: "mdi:battery", charger: "mdi:ev-station", vehicle: "mdi:car",
};
const style = `
  :host{display:block}ha-card{display:block;overflow:hidden}
  ha-card{container-type:inline-size}h2{font-size:20px;margin:0;padding:16px 16px 8px}
  .scene{position:relative;background:linear-gradient(135deg,#253c4d,#10272c);container-type:inline-size;isolation:isolate}
  .background,.lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .background{object-fit:contain;z-index:-1}.lines{overflow:visible}
  .wire{fill:none;stroke-width:2;opacity:.35;vector-effect:non-scaling-stroke}
  .pulse{fill:none;stroke-width:3;stroke-dasharray:8 15;vector-effect:non-scaling-stroke;animation:flow 1.3s linear infinite}
  .pulse.reverse{animation-direction:reverse}
  @keyframes flow{to{stroke-dashoffset:-46}}
  .node{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;color:white;cursor:pointer}
  .art{display:flex;align-items:center;justify-content:center;width:100%;height:100%}
  .art img{width:100%;height:100%;object-fit:contain}
  .art ha-icon{--mdc-icon-size:clamp(18px,4cqw,48px);filter:drop-shadow(0 1px 3px #000)}
  .caption{position:absolute;top:100%;left:50%;transform:translateX(-50%);width:max-content;max-width:35cqw;
    font-size:clamp(10px,1.5cqw,16px);line-height:1.25;text-shadow:0 1px 3px #000,0 0 5px #000;
    text-align:center;background:#10272cb0;border-radius:5px;padding:2px 5px}
  .caption strong,.caption span{display:block}.node:focus-visible{outline:2px solid var(--primary-color)}
  .summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;padding:16px}
  .metric{background:var(--secondary-background-color);border:0;border-radius:8px;padding:12px;text-align:left;color:var(--primary-text-color);cursor:pointer}
  .metric span,.metric strong{display:block}.metric span{font-size:12px;color:var(--secondary-text-color)}
  .metric strong{margin-top:5px;font-size:18px}.note{font-size:12px;color:var(--secondary-text-color);padding:8px 16px}
  .device-summary{display:none;padding-top:0}.device-summary strong{font-size:14px}
  @container (max-width:500px){.caption span{display:none}.device-summary{display:grid}}
  @media(prefers-reduced-motion:reduce){.pulse{animation:none}}
`;
export class CustomisableSolarCard extends HTMLElement {
  static getStubConfig() { return defaultConfig(); }
  static getConfigElement() { return document.createElement("customisable-solar-card-editor"); }
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  setConfig(config) {
    this.config = normaliseConfig(config);
    this._build();
    this._update();
  }
  set hass(hass) {
    this._hass = hass;
    this._update();
  }
  getCardSize() { return 9; }
  getGridOptions() { return { columns: "full", rows: "auto", min_columns: 6 }; }
  _moreInfo(id) {
    if (id) this.dispatchEvent(new CustomEvent("hass-more-info", {
      detail: { entityId: id }, bubbles: true, composed: true,
    }));
  }
  _build() {
    const css = document.createElement("style");
    css.textContent = style;
    const card = document.createElement("ha-card");
    const heading = document.createElement("h2");
    heading.textContent = this.config.title;
    const scene = document.createElement("div");
    scene.className = "scene";
    scene.style.aspectRatio = this.config.scene.aspect_ratio;
    this._background = document.createElement("img");
    this._background.className = "background";
    this._background.alt = "House scene";
    this._background.addEventListener("error", () => {
      this._background.hidden = true;
      this._backgroundFailed = true;
      this._update();
    });
    const svg = document.createElementNS(SVG, "svg");
    svg.classList.add("lines");
    svg.setAttribute("viewBox", "0 0 1000 1000");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    this._lines = this.config.connections.map((connection) => {
      const group = document.createElementNS(SVG, "g");
      const base = document.createElementNS(SVG, "path");
      const pulse = document.createElementNS(SVG, "path");
      for (const [path, kind] of [[base, "wire"], [pulse, "pulse"]]) {
        path.setAttribute("d", connectionPath(connection, this.config.equipment));
        path.setAttribute("class", kind);
        path.setAttribute("stroke", connection.color);
        group.append(path);
      }
      svg.append(group);
      return { connection, group, pulse };
    });
    scene.append(this._background, svg);
    this._nodes = this.config.equipment.map((item) => {
      const button = document.createElement("button");
      button.className = "node";
      button.style.left = `${item.x}%`;
      button.style.top = `${item.y}%`;
      button.style.width = `${item.width}%`;
      button.style.height = `${item.height}%`;
      button.setAttribute("aria-label", item.name);
      const art = document.createElement("span");
      art.className = "art";
      art.style.transform = `rotate(${item.rotation}deg)`;
      const image = document.createElement("img");
      image.alt = item.name;
      const icon = document.createElement("ha-icon");
      icon.setAttribute("icon", ICONS[item.type]);
      image.addEventListener("error", () => {
        image.hidden = true;
        icon.hidden = false;
        image.dataset.failed = image.getAttribute("src");
      });
      art.append(image, icon);
      const caption = document.createElement("span");
      caption.className = "caption";
      const name = document.createElement("strong");
      name.textContent = item.name;
      caption.append(name);
      const values = Object.entries(item.entities).filter(([, id]) => id).map(([key, id]) => {
        const span = document.createElement("span");
        caption.append(span);
        return { key, id, span };
      });
      button.append(art, caption);
      button.addEventListener("click", () => this._moreInfo(values[0]?.id));
      scene.append(button);
      return { item, button, image, icon, values };
    });
    const summary = document.createElement("div");
    summary.className = "summary";
    this._metrics = Object.entries(this.config.plant).filter(([, id]) => id).map(([key, id]) => {
      const button = document.createElement("button");
      button.className = "metric";
      const label = document.createElement("span");
      label.textContent = PLANT_FIELDS[key];
      const value = document.createElement("strong");
      button.append(label, value);
      button.addEventListener("click", () => this._moreInfo(id));
      summary.append(button);
      return { key, id, value };
    });
    const devices = document.createElement("div");
    devices.className = "summary device-summary";
    for (const { item, values } of this._nodes) {
      if (!values.length) continue;
      const button = document.createElement("button");
      button.className = "metric";
      const name = document.createElement("strong");
      name.textContent = item.name;
      button.append(name);
      for (const value of values) {
        value.mobile = document.createElement("span");
        button.append(value.mobile);
      }
      button.addEventListener("click", () => this._moreInfo(values[0].id));
      devices.append(button);
      this._nodes.find((node) => node.item.id === item.id).mobile = button;
    }
    this._note = document.createElement("div");
    this._note.className = "note";
    card.append(heading, scene, summary, devices, this._note);
    this.shadowRoot.replaceChildren(css, card);
    this._backgroundKey = undefined;
    this._backgroundFailed = false;
  }
  _update() {
    if (!this.config || !this._nodes) return;
    const hass = this._hass, warnings = [];
    let configured = false;
    const measure = (id, kind) => {
      configured = true;
      const value = readNumber(hass, id, kind);
      if (value === null) warnings.push(id);
      return value;
    };
    const src = selectImage(this.config.scene, isDay(hass), hass?.states?.[this.config.weather_entity]?.state);
    if (src !== this._backgroundKey) {
      this._backgroundKey = src;
      this._backgroundFailed = false;
      if (src) this._background.src = src;
      else this._background.removeAttribute("src");
    }
    this._background.hidden = !src || this._backgroundFailed;
    for (const { item, button, image, icon, values, mobile } of this._nodes) {
      button.hidden = !isVisible(item, hass);
      if (mobile) mobile.hidden = button.hidden;
      const url = equipmentImage(item, this.config, hass);
      if (url && image.getAttribute("src") !== url) {
        delete image.dataset.failed;
        image.src = url;
      }
      image.hidden = !url || image.dataset.failed === url;
      icon.hidden = !image.hidden;
      for (const { key, id, span, mobile } of values) {
        const value = measure(id, key);
        span.textContent = `${key === "power" ? "" : `${DEVICE_FIELDS[key]}: `}${formatValue(value, key)}`;
        if (mobile) mobile.textContent = `${DEVICE_FIELDS[key]}: ${formatValue(value, key)}`;
      }
    }
    for (const { key, id, value } of this._metrics) {
      const kind = key.endsWith("_power") ? "power" : key.endsWith("_soc") ? "soc" : "energy";
      value.textContent = formatValue(measure(id, kind), kind);
    }
    for (const { connection, group, pulse } of this._lines) {
      const ends = this.config.equipment.filter((item) => item.id === connection.from || item.id === connection.to);
      group.style.display = ends.every((item) => isVisible(item, hass)) ? "" : "none";
      const value = connectionPower(hass, connection);
      if (connection.power_entity) {
        configured = true;
        if (value === null) warnings.push(connection.power_entity);
      }
      pulse.style.display = value !== null && Math.abs(value) > connection.threshold ? "" : "none";
      pulse.classList.toggle("reverse", value < 0);
    }
    const notes = [];
    if (!configured) notes.push("Choose your entities in the card editor. No readings or flows are simulated.");
    if (warnings.length) notes.push(`Missing, unavailable or unsupported units: ${[...new Set(warnings)].join(", ")}`);
    if (this._backgroundFailed) notes.push("House image could not be loaded; showing neutral background.");
    notes.push(`Development preview ${VERSION}`);
    this._note.textContent = notes.join(" · ");
  }
}
if (!customElements.get("customisable-solar-card")) {
  customElements.define("customisable-solar-card", CustomisableSolarCard);
}
