// Offline DOM smoke tests. These mock components are NOT HA acceptance coverage.
const results = [];
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
  results.push(`PASS: ${message}`);
};
const tick = () => Promise.resolve();
try {
  customElements.define("ha-icon", class extends HTMLElement {
    connectedCallback() {
      this.textContent = { "mdi:solar-power": "☀", "mdi:home": "⌂", "mdi:transmission-tower": "⚡", "mdi:car": "🚗" }[this.getAttribute("icon")] ?? "◇";
    }
  });
  customElements.define("ha-form", class extends HTMLElement {
    set schema(value) { this._schema = value; }
    get schema() { return this._schema; }
    set data(value) { this._data = value; }
    get data() { return this._data; }
  });
  // Archived prototype regression checks, not the current entry point.
  await import("../src/card.js");
  await import("../src/editor.js");
  const { defaultConfig, normaliseConfig } = await import("../src/model.js");
  const config = defaultConfig();
  config.title = "<img src=x onerror=alert(1)> Solar scene";
  config.plant = { solar_power: "sensor.solar", home_power: "sensor.home" };
  config.equipment.find((node) => node.id === "battery_1").entities = { soc: "sensor.soc", power: "sensor.battery" };
  config.equipment.push(
    { id: "inverter_2", type: "inverter", name: "Inverter 2", x: 62, y: 48, width: 6, height: 12, entities: { power: "sensor.inverter_2" } },
    { id: "battery_2", type: "battery", name: "Battery 2", x: 62, y: 72, width: 8, height: 15, entities: { soc: "sensor.soc_2" } },
  );
  config.connections[0].power_entity = "sensor.solar";
  config.connections.push({ id: "second_pair", from: "inverter_2", to: "battery_2", power_entity: "sensor.battery" });
  const mock = (value, unit) => ({ state: String(value), attributes: { unit_of_measurement: unit } });
  const hass = { states: {
    "sensor.solar": mock(3.5, "kW"), "sensor.home": mock(850, "W"),
    "sensor.soc": mock(82, "%"), "sensor.battery": mock(-0.75, "kW"),
    "sensor.inverter_2": mock(1.6, "kW"), "sensor.soc_2": mock(64, "%"),
  } };
  const card = document.createElement("customisable-solar-card");
  card.setConfig(config);
  card.hass = hass;
  document.querySelector("#card").append(card);
  await tick();
  assert(card.shadowRoot.querySelectorAll(".node").length === 7, "renders separate inverters and batteries");
  assert(card.shadowRoot.querySelector("h2").textContent === config.title, "untrusted title remains literal text");
  assert(card.shadowRoot.querySelector("h2 img") === null, "title does not inject markup");
  assert(card.shadowRoot.querySelector(".metric strong").textContent === "3.50 kW", "plant summary uses selected plant sensor");
  assert(card.shadowRoot.querySelectorAll(".pulse.reverse").length === 1, "negative power reverses only its measured connection");
  assert(card.shadowRoot.querySelector(".pulse").style.display !== "none", "valid solar power animates its connection");
  assert([...card.shadowRoot.querySelectorAll(".pulse")].some((line) => line.style.display === "none"), "unbound lines never simulate activity");
  let moreInfo;
  card.addEventListener("hass-more-info", (event) => { moreInfo = event.detail.entityId; });
  card.shadowRoot.querySelector(".metric").click();
  assert(moreInfo === "sensor.solar", "click opens the mapped entity, not an invented one");
  const before = card.shadowRoot.querySelector(".node");
  card.hass = { states: { ...hass.states, "sensor.solar": mock("unavailable", "kW") } };
  assert(card.shadowRoot.querySelector(".metric strong").textContent === "—", "unavailable plant data is not shown as zero");
  assert(card.shadowRoot.querySelector(".pulse").style.display === "none", "unavailable power stops the flow animation");
  assert(card.shadowRoot.querySelector(".node") === before, "hass updates preserve DOM nodes and click focus");
  card.hass = hass;

  const editor = document.createElement("customisable-solar-card-editor");
  editor.setConfig(config);
  editor.hass = hass;
  document.querySelector("#editor").append(editor);
  await tick();
  let emitted;
  editor.addEventListener("config-changed", (event) => { emitted = event.detail.config; });
  const forms = [...editor.shadowRoot.querySelectorAll("ha-form")];
  assert(forms.some((form) => form.schema.some((field) => field.selector?.entity)), "editor supplies native HA entity selector schemas");
  assert(forms.every((form) => form.hass === hass), "all selector forms receive hass");
  const plantForm = forms.find((form) => form.schema.some((field) => field.name === "solar_power"));
  plantForm.dispatchEvent(new CustomEvent("value-changed", {
    detail: { value: { ...plantForm.data, solar_power: "sensor.new_solar" } },
  }));
  assert(emitted.plant.solar_power === "sensor.new_solar", "entity selection emits a complete updated configuration");
  assert(emitted.equipment.length === 7 && emitted.equipment[4].entities.soc === "sensor.soc", "plant edit preserves all device mappings");
  assert(config.plant.solar_power === "sensor.solar", "editor does not mutate the caller's configuration");
  plantForm.dispatchEvent(new CustomEvent("value-changed", {
    detail: { value: { ...plantForm.data, home_power: "sensor.new_home" } },
  }));
  assert(emitted.plant.solar_power === "sensor.new_solar", "sequential form changes retain previous edits");
  const lineForm = forms.find((form) => form.schema.some((field) => field.name === "points_json"));
  const prior = JSON.stringify(emitted);
  lineForm.dispatchEvent(new CustomEvent("value-changed", {
    detail: { value: { ...lineForm.data, points_json: "invalid JSON" } },
  }));
  assert(JSON.stringify(emitted) === prior, "invalid waypoint JSON never emits a broken configuration");
  assert(editor.shadowRoot.querySelector(".error").textContent.length > 0, "invalid input displays an error");
  editor.shadowRoot.querySelectorAll("button")[0].click();
  assert(!emitted.equipment.some((item) => item.id === "solar"), "remove equipment changes only editor configuration");
  assert(!emitted.connections.some((line) => line.from === "solar" || line.to === "solar"), "removing equipment also removes dangling connections");
  assert(normaliseConfig(emitted).equipment.length === 6, "edited configuration still validates");
  const addButton = [...editor.shadowRoot.querySelectorAll("button")].find((button) => button.textContent.startsWith("Add inverter"));
  addButton.click();
  assert(emitted.equipment.length === 7, "manual editor can add equipment");
  assert(emitted.plant.solar_power === "sensor.new_solar", "adding equipment preserves selected entities");
  card.setConfig({ ...config, title: "Solar power — mock preview" });
  card.hass = hass;
  await tick();
  const mobile = window.innerWidth <= 500;
  assert(getComputedStyle(card.shadowRoot.querySelector(".device-summary")).display === (mobile ? "grid" : "none"),
    "small cards move equipment readings into a separate readable summary");
  if (mobile) {
    assert(getComputedStyle(card.shadowRoot.querySelector(".caption span")).display === "none",
      "mobile scene hides long readings to avoid overlapping labels");
  }
  document.querySelector("#results").textContent = `BROWSER_TEST_PASS ${results.length}\n${results.join("\n")}`;
} catch (error) {
  document.querySelector("#results").textContent = `BROWSER_TEST_FAIL\n${results.join("\n")}\n${error.stack}`;
}
