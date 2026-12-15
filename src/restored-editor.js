// SPDX-License-Identifier: Apache-2.0
import { normaliseRestored, makeLayout, ENTITY_KEYS } from "./restored-config.js";
import { DEVICE_FIELDS } from "./model.js";
import { DEFAULT_CATALOG_URL, loadCatalog, applyCatalogPack } from "./pack-catalog.js";
import { STORAGE_GUIDE, HOUSE_IMAGE_PROMPT, CAR_IMAGE_PROMPT, PACK_FILENAMES } from "./image-pack-help.js";
import {
  primaryEquipmentBox, updatePrimaryEquipment, layoutPrompt, primaryLabel, updatePrimaryLabel, extraLabel,
  NATIVE_ROUTES, nativeRoute, straightPoints, pointsPath, updateNativeRoute, connectionPoints, updateConnectionPoints,
} from "./editor-geometry.js";

const clone = (value) => JSON.parse(JSON.stringify(value));
const text = (name, label = name, multiline = false) => ({ name, label, selector: { text: { multiline } } });
const entity = (name, label = name) => ({ name, label, selector: { entity: {} } });
const number = (name, min, max) => ({ name, selector: { number: { min, max, step: 0.1, mode: "box" } } });
const choice = (name, label, options) => ({ name, label, selector: { select: { options, mode: "dropdown" } } });
export class RestoredEditor extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: "open" }); this._forms = []; }
  setConfig(config) {
    if (this._config && JSON.stringify(this._config) === JSON.stringify(config)) return;
    this._config = clone(normaliseRestored(config));
    this._render();
  }
  set hass(hass) { this._hass = hass; for (const form of this._forms) form.hass = hass; }
  async connectedCallback() {
    try {
      const helpers = await window.loadCardHelpers?.();
      await helpers?.createCardElement({ type: "tile", entity: "sun.sun" })?.constructor.getConfigElement?.();
    } catch { /* The host may already have loaded ha-form. YAML remains available. */ }
    if (this.isConnected) this._loadCatalogue();
  }
  _commit(config) {
    try {
      this._config = clone(normaliseRestored(config));
      this._error.textContent = "";
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: clone(this._config) } }));
      return true;
    } catch (error) { this._error.textContent = error.message; return false; }
  }
  _section(name, open = false) {
    const section = document.createElement("details"), heading = document.createElement("summary");
    heading.textContent = name; section.open = open; section.append(heading); this.shadowRoot.append(section);
    return section;
  }
  _form(parent, schema, data, update) {
    const form = document.createElement("ha-form");
    form.hass = this._hass; form.schema = schema; form.data = data;
    form.computeLabel = (field) => field.label ?? field.name.replaceAll("_", " ");
    form.addEventListener("value-changed", (event) => {
      event.stopPropagation();
      try {
        if (this._commit(update(event.detail.value))) {
          form.data = event.detail.value;
          this._syncForms(form);
        }
      }
      catch (error) { this._error.textContent = error.message; }
    });
    parent.append(form); this._forms.push(form);
    return form;
  }
  _syncForms(changed) {
    for (const form of this._forms) {
      if (form === changed) continue;
      if (form._jsonKey) form.data = { json: JSON.stringify(this._config[form._jsonKey], null, 2) };
      if (form._primaryKind) form.data = primaryEquipmentBox(this._config.scene, form._primaryKind);
      if (form._labelKind) form.data = primaryLabel(this._config.scene, form._labelKind);
      if (form._extraLabelId || form._extraEquipmentId) {
        const item = this._config.equipment.find((entry) => entry.id === (form._extraLabelId || form._extraEquipmentId));
        if (!item) continue;
        form.data = form._extraLabelId ? extraLabel(item) : {
          ...item, ...Object.fromEntries(Object.entries(item.entities).map(([key, value]) => [`entity_${key}`, value])),
        };
      }
    }
    // Do not destroy the route table while a coordinate field has focus.
    if (this._routePanel && !this._routePanel.contains(this.shadowRoot.activeElement)) this._renderRoutePanel();
  }
  _routeData() {
    const selected = this._routeId ?? "native:solarFlow";
    if (selected.startsWith("extra:")) {
      const id = selected.slice(6);
      if (!this._config.connections.some((line) => line.id === id)) { this._routeId = "native:solarFlow"; return this._routeData(); }
      return { extra: true, id, points: connectionPoints(this._config, id) };
    }
    const id = selected.slice(7), d = nativeRoute(this._config.scene, id);
    return { extra: false, id, d, points: straightPoints(d) };
  }
  _saveRoute(points) {
    try {
      const route = this._routeData();
      const config = route.extra ? updateConnectionPoints(this._config, route.id, points) : updateNativeRoute(this._config, route.id, points);
      if (!this._commit(config)) return false;
      this._syncForms();
      this._drawRoutePreview();
      return true;
    } catch (error) { this._error.textContent = error.message; return false; }
  }
  _drawRoutePreview() {
    if (!this._routePreviewPath) return;
    const route = this._routeData(), layout = makeLayout(this._config.scene);
    const d = route.extra
      ? pointsPath(route.points.map(([x, y]) => [x * layout.SCENE.width / 100, y * layout.SCENE.height / 100]))
      : route.d;
    this._routePreviewPath.setAttribute("d", d);
  }
  _renderRoutePanel() {
    if (!this._routePanel) return;
    const panel = this._routePanel;
    panel.replaceChildren();
    const heading = document.createElement("summary"); heading.textContent = "Energy lines — coordinates and waypoints"; panel.append(heading);
    const help = document.createElement("p");
    help.textContent = this._config.scene.auto_routes
      ? "Automatic routing is on: main lines follow the equipment edges and existing Solar, Home and Grid markers. Move the equipment/markers in their position forms and the card recalculates the lines. Saved manual paths are retained but not used until you turn automatic routing off. Extra links with manual waypoints keep those overrides."
      : "Choose a line. Main routes and label leaders use scene coordinates; extra device links use percentages. Enable Automatic power lines to attach endpoints to equipment and markers. Curves remain unchanged until you explicitly convert them. The diagram previews the selected line; HA's card preview shows it over the house.";
    panel.append(help);
    const select = document.createElement("select"); select.setAttribute("aria-label", "Energy line");
    const options = [
      ...Object.entries(NATIVE_ROUTES).map(([id, label]) => [`native:${id}`, label]),
      ...this._config.connections.map((line) => [`extra:${line.id}`, `Extra: ${line.id} (${line.from} → ${line.to})`]),
    ];
    for (const [id, label] of options) {
      const option = document.createElement("option"); option.value = id; option.textContent = label; select.append(option);
    }
    this._routeData(); select.value = this._routeId ?? "native:solarFlow";
    select.addEventListener("change", () => { this._routeId = select.value; this._renderRoutePanel(); });
    panel.append(select);
    const route = this._routeData(), scene = makeLayout(this._config.scene).SCENE;
    const units = document.createElement("p");
    units.textContent = route.extra ? "This link: percentages, x/y 0–100. Explicit endpoints stay fixed when equipment moves." : `This line: scene coordinates, ${scene.width} wide × ${scene.height} high.`;
    panel.append(units);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${scene.width} ${scene.height}`);
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Selected energy line preview");
    svg.style.cssText = "display:block;width:100%;height:150px;background:#eef3f5;border:1px solid #9aa;border-radius:6px";
    this._routePreviewPath = document.createElementNS(svg.namespaceURI, "path");
    this._routePreviewPath.setAttribute("fill", "none"); this._routePreviewPath.setAttribute("stroke", "#008b79");
    this._routePreviewPath.setAttribute("stroke-width", "3"); this._routePreviewPath.setAttribute("vector-effect", "non-scaling-stroke");
    svg.append(this._routePreviewPath); panel.append(svg); this._drawRoutePreview();
    if (this._config.scene.auto_routes && !route.extra) return;
    if (!route.points) {
      const note = document.createElement("p"); note.textContent = "Existing curved/complex SVG route preserved. Coordinate editing is available after conversion. Cancel the card editor to discard an unsaved conversion.";
      panel.append(note);
      this._button(panel, "Convert this curve to editable waypoints", () => {
        try {
          const path = document.createElementNS(svg.namespaceURI, "path"); path.setAttribute("d", this._routeData().d);
          const length = path.getTotalLength();
          if (!Number.isFinite(length) || length <= 0) throw new Error("This SVG route cannot be sampled; use Advanced layout.");
          const points = Array.from({ length: 9 }, (_, index) => {
            const point = path.getPointAtLength(length * index / 8); return [point.x, point.y];
          });
          if (this._saveRoute(points)) this._renderRoutePanel();
        } catch (error) { this._error.textContent = error.message; }
      });
      return;
    }
    const table = document.createElement("table"); table.style.width = "100%";
    const head = document.createElement("tr");
    for (const value of ["Point", "X", "Y", ""]) { const th = document.createElement("th"); th.textContent = value; head.append(th); }
    table.append(head);
    route.points.forEach((point, index) => {
      const row = document.createElement("tr"), label = document.createElement("td");
      label.textContent = index === 0 ? "Start" : index === route.points.length - 1 ? "End" : `Waypoint ${index}`; row.append(label);
      for (const [axis, axisIndex] of [["X", 0], ["Y", 1]]) {
        const cell = document.createElement("td"), input = document.createElement("input");
        input.type = "number"; input.step = "any"; input.min = "0";
        input.max = String(route.extra ? 100 : axisIndex === 0 ? scene.width : scene.height);
        input.value = point[axisIndex]; input.setAttribute("aria-label", `${label.textContent} ${axis}`);
        input.style.cssText = "box-sizing:border-box;width:100%;min-width:65px";
        input.addEventListener("change", () => {
          if (!input.checkValidity() || !input.value.trim()) { this._error.textContent = "Enter a coordinate inside the stated range."; return; }
          const points = this._routeData().points.map((entry) => [...entry]);
          points[index][axisIndex] = Number(input.value); this._saveRoute(points);
        });
        cell.append(input); row.append(cell);
      }
      const actions = document.createElement("td");
      if (index > 0 && index < route.points.length - 1) this._button(actions, "Remove", () => {
        const points = this._routeData().points.map((entry) => [...entry]); points.splice(index, 1);
        if (this._saveRoute(points)) this._renderRoutePanel();
      });
      row.append(actions); table.append(row);
    });
    panel.append(table);
    this._button(panel, "Add waypoint before end", () => {
      const points = this._routeData().points.map((entry) => [...entry]), a = points.at(-2), b = points.at(-1);
      points.splice(points.length - 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      if (this._saveRoute(points)) this._renderRoutePanel();
    });
  }
  _button(parent, label, action) {
    const button = document.createElement("button"); button.type = "button"; button.textContent = label;
    button.addEventListener("click", action); parent.append(button);
  }
  _json(title, value, update, help = "", configKey = "") {
    const section = this._section(title);
    if (help) { const note = document.createElement("p"); note.textContent = help; section.append(note); }
    const form = this._form(section, [text("json", "JSON (manual configuration)", true)],
      { json: JSON.stringify(value, null, 2) }, (data) => update(JSON.parse(data.json)));
    form._jsonKey = configKey;
    return section;
  }
  async _loadCatalogue(fetcher) {
    const url = this._config?.image_pack_catalog || DEFAULT_CATALOG_URL;
    const request = (this._catalogueRequest ?? 0) + 1;
    this._catalogueRequest = request;
    this._catalogueStatus.textContent = "Loading registered image packs…";
    try {
      const packs = await loadCatalog(url, fetcher);
      if (request !== this._catalogueRequest || url !== (this._config?.image_pack_catalog || DEFAULT_CATALOG_URL)) return;
      this._catalogueKey = url;
      this._cataloguePacks = packs;
      this._catalogueMessage = `Loaded ${packs.length} registered packs. Choosing one fills in its folder, layout and file format.`;
    } catch (error) {
      if (request !== this._catalogueRequest) return;
      this._catalogueKey = url;
      this._cataloguePacks = [];
      this._catalogueMessage = `${error.message} Existing artwork settings remain active. See pack setup instructions, or use HA's YAML editor for legacy settings.`;
    }
    this._renderPackChooser();
  }
  _renderPackChooser() {
    if (!this._packSection) return;
    const section = this._packSection;
    section.replaceChildren();
    const heading = document.createElement("summary");
    heading.textContent = "Choose an installed image pack";
    section.append(heading);
    const info = document.createElement("p");
    info.textContent = "This chooser lists registered packs from a local catalogue, not arbitrary folders on the server.";
    section.append(info);
    this._button(section, "Load/refresh installed packs", () => this._loadCatalogue());
    this._catalogueStatus = document.createElement("p");
    this._catalogueStatus.setAttribute("role", "status");
    const current = this._config.image_pack_catalog || DEFAULT_CATALOG_URL;
    const packs = this._catalogueKey === current ? this._cataloguePacks ?? [] : [];
    this._catalogueStatus.textContent = this._catalogueKey === current ? this._catalogueMessage : "Load a catalogue to choose packs. Existing saved artwork settings remain active.";
    section.append(this._catalogueStatus);
    for (const kind of ["house", "car"]) {
      const label = document.createElement("label");
      label.textContent = `Choose registered ${kind} pack`;
      const select = document.createElement("select");
      select.setAttribute("aria-label", label.textContent);
      const empty = document.createElement("option");
      empty.value = ""; empty.textContent = "Existing saved selection / choose a pack…"; select.append(empty);
      const choices = packs.filter((pack) => pack.kind === kind);
      for (const pack of choices) {
        const option = document.createElement("option");
        option.value = pack.id; option.textContent = `${pack.name} (${pack.format}, ${pack.layout})`;
        const directory = kind === "house" ? this._config.scene.weather_directory : this._config.vehicle_image_directory;
        option.selected = directory === pack.directory;
        select.append(option);
      }
      select.disabled = !choices.length;
      select.addEventListener("change", () => {
        const pack = choices.find((entry) => entry.id === select.value);
        if (pack && this._commit(applyCatalogPack(this._config, pack))) this._render();
      });
      label.append(select); section.append(label);
    }
  }
  _prompt(parent, title, prompt) {
    const currentPrompt = () => typeof prompt === "function" ? prompt() : prompt;
    const label = document.createElement("label");
    label.textContent = title;
    const textarea = document.createElement("textarea");
    textarea.readOnly = true; textarea.rows = 9; textarea.value = currentPrompt();
    parent.addEventListener("toggle", () => { if (parent.open) textarea.value = currentPrompt(); });
    textarea.setAttribute("aria-label", title);
    label.append(textarea); parent.append(label);
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    this._button(parent, `Copy ${title.toLowerCase()}`, async () => {
      textarea.value = currentPrompt();
      try { await navigator.clipboard.writeText(textarea.value); status.textContent = "Prompt copied."; }
      catch { textarea.focus(); textarea.select(); status.textContent = "Prompt selected. Copy it using your browser/device."; }
    });
    parent.append(status);
  }
  _render() {
    this._forms = [];
    const style = document.createElement("style");
    style.textContent = ":host{display:block}details{padding:12px;border:1px solid var(--divider-color);border-radius:8px;margin:10px 0}summary{font-weight:600;cursor:pointer}button{padding:8px;margin:10px 8px 0 0}.error{color:var(--error-color)}label{display:block;margin:12px 0}select,textarea{box-sizing:border-box;width:100%;padding:8px;margin-top:6px;background:var(--card-background-color,white);color:var(--primary-text-color,black);border:1px solid var(--divider-color,#ccc);border-radius:4px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}";
    const intro = document.createElement("p");
    intro.textContent = "Choose packs and entities, then position equipment, labels and energy-line waypoints. Main layout uses scene coordinates; extra devices use percentages. Saved artwork and legacy settings are preserved.";
    this._error = document.createElement("p"); this._error.className = "error"; this._error.setAttribute("role", "alert");
    this.shadowRoot.replaceChildren(style, intro, this._error);
    this._packSection = this._section("Choose an installed image pack", true);
    this._renderPackChooser();
    const instructions = this._section("Image pack storage, standard and AI generation prompts");
    const storage = document.createElement("pre"); storage.textContent = STORAGE_GUIDE; instructions.append(storage);
    const names = document.createElement("pre"); names.textContent = `Standard filenames (30 variants):\n${PACK_FILENAMES.join("\n")}`; instructions.append(names);
    const notice = document.createElement("p");
    notice.textContent = "An image generator may not produce exact sizes, aligned variants, alpha or WebP directly. Review a master image first, generate in batches, then verify/convert with a real image tool. This card never uploads photos or runs these prompts.";
    instructions.append(notice);
    this._prompt(instructions, "House generation prompt", HOUSE_IMAGE_PROMPT);
    this._prompt(instructions, "Car generation prompt", CAR_IMAGE_PROMPT);
    const setup = this._section("Image pack catalogue setup");
    const setupHelp = document.createElement("p");
    setupHelp.textContent = "The local catalog.json now includes _instructions and example entries. Add an entry to its packs list after uploading a folder, then refresh the chooser above. JSON does not support comments. The card only reads this catalogue; it never writes image files or changes catalogue entries.";
    setup.append(setupHelp);
    this._form(setup, [text("image_pack_catalog", "Catalogue URL")],
      { image_pack_catalog: this._config.image_pack_catalog || DEFAULT_CATALOG_URL },
      (data) => ({ ...this._config, ...data }));
    this._form(this._section("Title", true), [
      text("title"), text("name", "Subtitle (optional)"),
    ], {
      title: this._config.title, name: this._config.name,
    }, (data) => ({ ...this._config, ...data }));
    const picture = this._section("House picture");
    const pictureHelp = document.createElement("p");
    pictureHelp.textContent = "Fill removes borders by cropping the photo to the scene area without stretching. Fit shows the entire photo and may leave borders. Changing this can affect how the house aligns with equipment; artwork files and equipment coordinates are not modified.";
    picture.append(pictureHelp);
    this._form(picture, [choice("image_fit", "Picture sizing", [
      { value: "fill", label: "Fill — crop edges, no stretching (default)" },
      { value: "fit", label: "Fit — show whole photo, allow borders" },
    ])], { image_fit: this._config.scene.image_fit },
    (data) => ({ ...this._config, scene: { ...this._config.scene, image_fit: data.image_fit } }));
    for (const [kind, label] of [["inverter", "inverter"], ["battery", "battery"], ["charger", "car charger"]]) {
      const section = this._section(`Main ${label} — image and position`);
      const hint = document.createElement("p");
      hint.textContent = "Primary scene coordinates: x/y are the artwork's top-left, not percentages. Upload optional artwork to config/www/image/solar-packs/equipment/ and enter its /local/image/solar-packs/equipment/ URL. Blank image uses the bundled default. Use Equipment labels and Energy lines below to position readings and cables separately.";
      section.append(hint);
      const form = this._form(section, [
        text("image", `${label} image URL (optional)`),
        number("x", 0, 10000), number("y", 0, 10000),
        number("width", 1, 10000), number("height", 1, 10000),
      ], primaryEquipmentBox(this._config.scene, kind),
      (data) => updatePrimaryEquipment(this._config, kind, data));
      form._primaryKind = kind;
    }
    const labels = this._section("Equipment labels — main layout");
    const labelHelp = document.createElement("p");
    labelHelp.textContent = "Move Solar, Home, battery/SigenStor, Grid and the charger-reading group independently of their artwork. Coordinates are measured from the scene's top-left. Top/bottom selects the vertical label edge placed at y; charger y is its reading-group centre. In automatic mode the cables follow the equipment and markers.";
    labels.append(labelHelp);
    const bounds = makeLayout(this._config.scene).SCENE;
    for (const [kind, label] of [["pv", "Solar"], ["home", "Home"], ["battery", "Battery / SigenStor"], ["grid", "Grid"], ["charger", "Car charger readings"]]) {
      const title = document.createElement("h4"); title.textContent = label; labels.append(title);
      const form = this._form(labels, [
        number("x", 0, bounds.width), number("y", 0, bounds.height),
        ...(kind === "charger" ? [] : [choice("edge", "Vertical label anchor", ["top", "bottom"])]),
      ], primaryLabel(this._config.scene, kind),
      (data) => updatePrimaryLabel(this._config, kind, data));
      form._labelKind = kind;
    }
    const primary = ["pv_power", "home_power", "battery_power", "battery_soc", "battery_capacity", "grid_import_power", "grid_export_power", "ac_charger_power", "ac_charger_state", "weather"];
    for (const [title, keys] of [
      ["Main entity mappings", primary], ["History, energy counters and advanced entity mappings", ENTITY_KEYS.filter((key) => !primary.includes(key))],
    ]) {
      const data = Object.fromEntries(keys.filter((key) => typeof this._config.entities[key] === "string").map((key) => [key, this._config.entities[key]]));
      this._form(this._section(title, title.startsWith("Main")), keys.map((key) => entity(key)), data,
        (value) => ({ ...this._config, entities: { ...this._config.entities, ...value } }));
    }
    this._config.equipment.forEach((item, index) => {
      const section = this._section(`Separate equipment: ${item.name} [${item.id}]`);
      const hint = document.createElement("p");
      hint.textContent = "Extra equipment uses percentage coordinates: x/y are its centre. Image URL may reference an uploaded file in /local/image/solar-packs/equipment/. Blank uses the bundled equipment image. Choose this device's own sensors, not plant totals.";
      section.append(hint);
      const equipmentForm = this._form(section, [
        text("name"), choice("type", "Equipment type", [
          { value: "inverter", label: "Inverter" }, { value: "battery", label: "Battery" },
          { value: "charger", label: "Car charger" }, { value: "vehicle", label: "Vehicle (legacy)" },
          { value: "solar", label: "Solar" }, { value: "grid", label: "Grid" }, { value: "home", label: "Home" },
        ]),
        text("image", "Image URL (blank uses equipment default)"),
        number("x", 0, 100), number("y", 0, 100), number("width", 1, 100), number("height", 1, 100),
        ...Object.entries(DEVICE_FIELDS).map(([key, label]) => entity(`entity_${key}`, label)),
      ], { ...item, ...Object.fromEntries(Object.entries(item.entities).map(([key, value]) => [`entity_${key}`, value])) },
      (data) => {
        const next = clone(this._config), updated = { ...next.equipment[index], ...data, entities: {} };
        for (const key of Object.keys(DEVICE_FIELDS)) { updated.entities[key] = data[`entity_${key}`] ?? ""; delete updated[`entity_${key}`]; }
        next.equipment[index] = updated; return next;
      });
      equipmentForm._extraEquipmentId = item.id;
      const labelTitle = document.createElement("h4"); labelTitle.textContent = "Independent label position (%)"; section.append(labelTitle);
      const labelForm = this._form(section, [
        number("label_x", 0, 100), number("label_y", 0, 100),
      ], extraLabel(item), (data) => {
        const next = clone(this._config);
        next.equipment[index] = { ...next.equipment[index], label_x: data.label_x, label_y: data.label_y };
        return next;
      });
      labelForm._extraLabelId = item.id;
      this._button(section, "Remove equipment and its extra connections", () => {
        const next = clone(this._config);
        next.equipment.splice(index, 1);
        next.connections = next.connections.filter((line) => line.from !== item.id && line.to !== item.id);
        if (this._commit(next)) this._render();
      });
    });
    const add = this._section("Add separate equipment");
    for (const [type, label] of [["battery", "battery"], ["inverter", "inverter"], ["charger", "car charger"]]) {
      this._button(add, `Add ${label}`, () => {
        const next = clone(this._config); let n = 1;
        while (next.equipment.some((item) => item.id === `${type}_${n}`)) n++;
        next.equipment.push({ id: `${type}_${n}`, type, name: `${label[0].toUpperCase()}${label.slice(1)} ${n}`, x: 50, y: 50, width: 5, height: 10 });
        if (this._commit(next)) this._render();
      });
    }
    const routing = this._section("Automatic power lines", true);
    this._form(routing, [{ name: "auto_routes", label: "Automatically connect equipment and markers", selector: { boolean: {} } }],
      { auto_routes: this._config.scene.auto_routes ?? false },
      (data) => ({ ...this._config, scene: { ...this._config.scene, auto_routes: data.auto_routes } }));
    this._routePanel = this._section("Energy lines — coordinates and waypoints");
    this._renderRoutePanel();
    const advanced = this._json("Advanced layout", this._config.scene,
      (value) => ({ ...this._config, scene: value }),
      "Optional manual editing of primary equipment, label anchors and SVG routes. Use the numeric equipment sections for simple changes. For LLM help, copy the prompt below and attach a screenshot plus your desired positions. Review local image references before sharing. Return/paste only the complete scene JSON; this never edits sensors or device states.", "scene");
    this._prompt(advanced, "Layout editing prompt", () => layoutPrompt(this._config));
    this._json("Advanced connections", this._config.connections,
      (value) => ({ ...this._config, connections: value }),
      "Only needed for additional measured links between separate equipment entries. Each link needs a unique id, from/to equipment IDs, its own power_entity, optional percentage points, multiplier and threshold in W. Positive power runs from → to; multiplier -1 reverses it. Never infer per-device links by dividing plant totals. Existing native routes are under Advanced layout. Leave [] if no extra links are needed.", "connections");
  }
}
if (!customElements.get("customisable-solar-card-editor")) customElements.define("customisable-solar-card-editor", RestoredEditor);
