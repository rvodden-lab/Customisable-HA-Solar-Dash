const results = [];
const assert = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS: ${message}`); };
try {
  customElements.define("ha-form", class extends HTMLElement {});
  const bundled = new URLSearchParams(location.search).has("bundle");
  await import(bundled ? "../dist/customisable-solar-card.js" : "../src/index.js");
  const card = document.createElement("customisable-solar-card");
  // Network/history requests are mocked in this offline fixture. Live HA is
  // required for acceptance coverage of statistics/forecast responses.
  for (const method of ["_loadView", "_loadForecast", "_loadForecastWeek", "_loadEnergyDevices", "_updateSunTimes"]) card[method] = () => {};
  const configuration = {
    schema_version: 2, title: "Power", name: "",
    scene: {}, entities: {},
    equipment: [
      { id: "i2", name: "Second inverter", type: "inverter", x: 50, y: 70, width: 4, height: 10, entities: { power: "sensor.second_power" } },
      { id: "b2", name: "Second battery", type: "battery", x: 50, y: 88, width: 5, height: 9, entities: { soc: "sensor.second_soc" } },
    ],
    connections: [{ id: "pair_2", from: "i2", to: "b2", power_entity: "sensor.second_power" }],
  };
  card.setConfig(configuration);
  const state = (value, unit) => ({ state: String(value), attributes: { unit_of_measurement: unit } });
  const hass = {
    states: {
      "sensor.sigen_plant_pv_power": state(2.5, "kW"),
      "sensor.sigen_plant_consumed_power": state(0.85, "kW"),
      "sensor.sigen_plant_battery_power": state(1.65, "kW"),
      "sensor.sigen_plant_battery_state_of_charge": state(82, "%"),
      "sensor.sigen_plant_rated_energy_capacity": state(9, "kWh"),
      "sensor.sigen_plant_grid_import_power": state(0, "kW"),
      "sensor.sigen_plant_grid_export_power": state(0, "kW"),
      "sensor.second_power": state(-0.5, "kW"),
      "sensor.second_soc": state(64, "%"),
    },
    config: { time_zone: "Europe/London", unit_system: { temperature: "°C" } },
    themes: { darkMode: false },
  };
  document.querySelector("#card").append(card);
  card.hass = hass;
  assert(card.root.querySelector(".layout .scene"), "preserves scene/sidebar layout");
  assert(card.root.querySelector(".sidebar"), "preserves battery and energy sidebar");
  assert(card.root.querySelector("#chart"), "preserves power-history chart");
  assert(card.root.querySelector("#statChart"), "preserves energy-flow statistics");
  assert(card.root.querySelector("#pvDialog") && card.root.querySelector("#socDialog"), "preserves detailed popup dialogs");
  assert(card.root.querySelector("#pv").textContent === "2.50 kW", "native plant reading renders");
  assert(card.root.querySelector(".photo").getAttribute("preserveAspectRatio") === "xMidYMid slice", "Fill covers the photo viewport without distortion by default");
  assert(card.root.querySelectorAll(".added-equipment").length === 2, "separate equipment uses native visual styling");
  assert(card._flowStates.extra_pair_2.reverse, "additional links respect their own measured power sign");
  const photos = [...card.root.querySelectorAll(".photo")];
  assert(photos.every((image) => bundled
    ? image.getAttribute("href").startsWith("data:image/svg+xml;base64,")
    : image.getAttribute("href").endsWith("/assets/transparent.svg")), "no household artwork is required or fetched by default");
  assert(!customElements.get("sigenergy-flow-card"), "never registers or replaces the working card");
  const oldChart = card.root.querySelector("#chart");
  card.hass = hass;
  assert(card.root.querySelector("#chart") === oldChart, "runtime updates preserve chart DOM");
  let moreInfo;
  card.addEventListener("hass-more-info", (event) => { moreInfo = event.detail.entityId; });
  card.root.querySelector(".added-equipment button").click();
  assert(moreInfo === "sensor.second_power", "separate device opens its mapped entity");

  const editor = document.createElement("customisable-solar-card-editor");
  editor.setConfig({ ...configuration, vehicle_packs: [{ id: "legacy-car", name: "Legacy", image: "/local/old.png" }], vehicle_artwork_directory: "/local/legacy/" });
  editor.hass = hass;
  document.querySelector("#editor").append(editor);
  let emitted;
  editor.addEventListener("config-changed", (event) => { emitted = event.detail.config; });
  const forms = [...editor.shadowRoot.querySelectorAll("ha-form")];
  const mappings = forms.find((form) => form.schema.some((field) => field.name === "pv_power"));
  assert(!!mappings && mappings.schema[0].selector.entity, "entity-selection form is present");
  mappings.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { pv_power: "sensor.new_solar" } } }));
  assert(emitted.entities.pv_power === "sensor.new_solar", "native entity selectors emit the preserved schema");
  assert(emitted.equipment.length === 2, "mapping edit preserves separate equipment");
  const geometry = forms.find((form) => form.data?.json?.includes('"weather_images"'));
  const prior = JSON.stringify(emitted);
  geometry.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { json: "{broken" } } }));
  assert(JSON.stringify(emitted) === prior, "invalid geometry does not overwrite configuration");
  assert(editor.shadowRoot.querySelector(".error").textContent, "invalid geometry reports an error");
  // Reconfiguration must isolate per-card geometry, not mutate the source preset.
  const other = document.createElement("customisable-solar-card");
  other.setConfig({ schema_version: 2, scene: { inverter: { x: 99 } } });
  assert(other._layout.EQUIPMENT.inverter.x === 99 && card._layout.EQUIPMENT.inverter.x === 265, "instances do not share mutable geometry");
  other.remove();
  const fitCard = document.createElement("customisable-solar-card");
  fitCard.setConfig({ schema_version: 2, scene: { image_fit: "fit" } });
  assert(fitCard.root.querySelector(".photo").getAttribute("preserveAspectRatio") === "xMidYMid meet", "Fit retains the entire photo when explicitly selected");
  assert(card.root.querySelector(".photo").getAttribute("preserveAspectRatio") === "xMidYMid slice", "picture fit settings are independent between cards");
  const title = forms.find((form) => form.schema.some((field) => field.name === "title"));
  assert(title.schema.length === 2, "Title section contains title/subtitle only");
  assert(!forms.some((form) => form.schema.some((field) => ["image_night", "weather_layout", "vehicle_image_directory"].includes(field.name))), "redundant artwork fields are hidden from ordinary forms");
  title.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { title: "Renamed", name: "" } } }));
  assert(emitted.vehicle_packs[0].id === "legacy-car" && emitted.vehicle_artwork_directory === "/local/legacy/", "hidden legacy pack configuration survives unrelated edits");
  const chargerForm = forms.find((form) => form.closest("details").querySelector("summary").textContent === "Main car charger — image and position");
  chargerForm.dispatchEvent(new CustomEvent("value-changed", { detail: { value: {
    ...chargerForm.data, image: "/local/image/solar-packs/equipment/charger.webp", x: 123,
  } } }));
  assert(emitted.scene.charger.x === 123 && emitted.scene.charger.image.endsWith("/charger.webp"), "main charger image and position can be changed without JSON");
  assert(JSON.parse(geometry.data.json).charger.x === 123, "advanced JSON stays synchronised with numeric controls");
  const packCard = document.createElement("customisable-solar-card");
  packCard.setConfig({
    schema_version: 2, entities: { weather: "weather.test" },
    vehicle_image_directory: "/local/example-car/", vehicle_image_layout: "day-night", vehicle_image_extension: "png",
    vehicle_artwork_directory: "/local/legacy/", vehicle_artwork_entity: "input_select.legacy",
  });
  packCard._hass = { states: { "weather.test": { state: "cloudy" }, "input_select.legacy": { state: "old-pack" } } };
  assert(packCard._carHref(0, false) === "/local/example-car/night/cloudy.png", "direct car folder overrides old selector-based packs");
  await Promise.resolve(); await Promise.resolve();
  await editor._loadCatalogue(async () => ({
    ok: true, headers: new Headers(),
    text: async () => JSON.stringify({ version: 1, packs: [
      { id: "catalog-house", name: "Catalogue house", kind: "house", directory: "/local/catalog-house/", layout: "day-night", format: "jpg" },
      { id: "catalog-car", name: "Catalogue car", kind: "car", directory: "/local/catalog-car/", layout: "flat", format: "webp", frame: "cropped" },
    ] }),
  }));
  const houseSelect = editor.shadowRoot.querySelector('select[aria-label="Choose registered house pack"]');
  assert(houseSelect.options.length === 2, "registered house packs populate a usable dropdown");
  houseSelect.value = "catalog-house";
  houseSelect.dispatchEvent(new Event("change"));
  assert(emitted.scene.weather_directory === "/local/catalog-house/" && emitted.scene.weather_extension === "jpg", "choosing a pack applies path and encoding together");
  const carSelect = editor.shadowRoot.querySelector('select[aria-label="Choose registered car pack"]');
  carSelect.value = "catalog-car"; carSelect.dispatchEvent(new Event("change"));
  assert(emitted.vehicle_image_directory === "/local/catalog-car/" && emitted.vehicle_frame === "cropped", "car catalogue fills the direct folder and alignment");
  const prompts = [...editor.shadowRoot.querySelectorAll("textarea[readonly]")];
  assert(prompts.length === 3 && prompts[0].value.includes("photograph of my house"), "house/car generation and layout editing prompts are included");
  assert(editor.shadowRoot.textContent.includes("config/www/image/solar-packs/houses/"), "storage and naming instructions are visible in the editor");
  const summaries = [...editor.shadowRoot.querySelectorAll("summary")].map((el) => el.textContent);
  assert(summaries.includes("Advanced connections") && !summaries.includes("User-supplied vehicle packs"), "advanced links remain available while redundant vehicle JSON is hidden");
  for (const [label, type] of [["Add battery", "battery"], ["Add inverter", "inverter"], ["Add car charger", "charger"]]) {
    const beforeCount = editor._config.equipment.length;
    const button = [...editor.shadowRoot.querySelectorAll("button")].find((el) => el.textContent === label);
    button.click();
    assert(emitted.equipment.length === beforeCount + 1 && emitted.equipment.at(-1).type === type, `${label} creates the correct equipment type`);
  }
  const geometryBeforeLabels = JSON.stringify(editor._config.scene.flows ?? null);
  const solarLabel = editor._forms.find((form) => form._labelKind === "pv");
  solarLabel.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { x: 100, y: 200, edge: "top" } } }));
  assert(emitted.scene.readings.pv[0] === 100 && JSON.stringify(emitted.scene.flows ?? null) === geometryBeforeLabels, "moving a main label preserves every existing energy route");
  const extraLabelForm = editor._forms.find((form) => form._extraLabelId === "i2");
  const imageBefore = editor._config.equipment.find((item) => item.id === "i2").x;
  extraLabelForm.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { label_x: 60, label_y: 70 } } }));
  assert(emitted.equipment.find((item) => item.id === "i2").x === imageBefore, "separate label coordinates never move equipment artwork");
  card.setConfig(emitted); card.hass = hass;
  assert(Math.abs(parseFloat(card._id("pvButton").closest(".lead").style.left) - 100 / 1676 * 100) < 0.001, "main label position is applied to the rendered scene");
  assert(card._extraNodes.find((item) => item.item.id === "i2").caption.style.left === "60%", "separate equipment renders its independent percentage label position");
  const convert = [...editor._routePanel.querySelectorAll("button")].find((button) => button.textContent.startsWith("Convert this curve"));
  assert(!!convert, "curved routes require an explicit conversion action");
  convert.click();
  assert(editor._routeData().points.length === 9, "explicit conversion produces editable waypoints");
  let endX = editor._routePanel.querySelector('input[aria-label="End X"]');
  endX.value = "1111"; endX.dispatchEvent(new Event("change"));
  assert(editor._routeData().points.at(-1)[0] === 1111, "native energy-line endpoint can be edited without JSON");
  const count = editor._routeData().points.length;
  [...editor._routePanel.querySelectorAll("button")].find((button) => button.textContent === "Add waypoint before end").click();
  assert(editor._routeData().points.length === count + 1, "native route editor adds waypoints");
  [...editor._routePanel.querySelectorAll("button")].find((button) => button.textContent === "Remove").click();
  assert(editor._routeData().points.length === count, "native route editor removes intermediate waypoints");
  const routeSelect = editor._routePanel.querySelector('select[aria-label="Energy line"]');
  routeSelect.value = "extra:pair_2"; routeSelect.dispatchEvent(new Event("change"));
  const startX = editor._routePanel.querySelector('input[aria-label="Start X"]');
  startX.value = "25"; startX.dispatchEvent(new Event("change"));
  assert(emitted.connections[0].start[0] === 25 && emitted.connections[0].power_entity === "sensor.second_power", "extra-link endpoint edits use percentages and preserve measurements");
  const automatic = {
    ...configuration, equipment: [], connections: [],
    scene: {
      auto_routes: true,
      inverter: { x: 1500, y: 500, width: 70, height: 84 },
      battery: { x: 1500, y: 686, width: 96, height: 100 },
      charger: { x: 400, y: 550, width: 58, height: 77.35 },
      readings: { pv: [800, 100, "top"], home: [500, 700, "top"], grid: [1450, 20, "top"], battery: [1000, 700, "top"] },
    },
  };
  card.setConfig(automatic); card.hass = hass;
  // Headless Chrome's virtual-time DOM dump can defer animation frames forever.
  // Yield one task, then fit synchronously; geometry reads force layout without
  // requiring a painted frame. Keep all visible-path assertions below.
  await new Promise((resolve) => setTimeout(resolve, 0));
  card._fitScene();
  assert(!card._automaticGeometry.warnings.length, "automatic paths find routes at the actual viewport width");
  assert(card._id("gridFlow").querySelector(".wire").getTotalLength() > 0, "Grid line is visible at the actual viewport width");
  const previousRoute = card._id("gridFlow").querySelector(".wire").getAttribute("d");
  card.setConfig({ ...automatic, scene: { ...automatic.scene, readings: { ...automatic.scene.readings, grid: [1300, 80, "top"] } } });
  card.hass = hass; card._fitScene();
  assert(card._id("gridFlow").querySelector(".wire").getAttribute("d") !== previousRoute, "moving a marker regenerates the visible path");
  assert(!card._automaticGeometry.warnings.length, "moving a marker leaves valid routes");
  const autoForm = editor._forms.find((form) => form.schema.some((field) => field.name === "auto_routes"));
  assert(!!autoForm, "automatic routing has an editor toggle");
  autoForm.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { auto_routes: true } } }));
  assert(emitted.scene.auto_routes === true, "automatic toggle emits compatible scene configuration");
  if (card._id("plane").classList.contains("compact")) {
    assert(getComputedStyle(card._id("gridFlow").querySelector(".wire")).vectorEffect === "non-scaling-stroke", "mobile lines retain screen-space thickness");
  }
  document.querySelector("#results").textContent = `BROWSER_TEST_PASS ${results.length}\n${results.join("\n")}`;
} catch (error) {
  document.querySelector("#results").textContent = `BROWSER_TEST_FAIL\n${results.join("\n")}\n${error.stack}`;
}
