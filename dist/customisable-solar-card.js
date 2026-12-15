/*! Customisable HA Solar Dash v0.3.0-beta.1 | Apache-2.0
Customisable HA Solar Dash — 0.3.0-beta.1
Copyright 2025-2026 Jean-Yves Avenard
Copyright 2026 Customisable HA Solar Dash contributors

Includes an Apache-2.0 derivative of Sigenergy Flow Card v75:
https://github.com/jyavenard/sigenergy-flow-card
Source: the owner's deployed, previously customised v75 engine.
Source SHA-256: 72446aba9b94e1289a3411b2722ae7c94db30c091d6f374f1260aa1e9f3c1836

The original copyright/licence header is retained in src/sigenergy-base.js.
Changes to that derivative: exports instead of original element registration;
instance-isolated scene geometry; removed all embedded images and site paths;
external equipment artwork; distinct learned-overhead browser storage key.
The wrapper adds entity-selection forms, configurable image references, native
geometry overrides and independently mapped equipment/links.
The historical/statistics/rendering engine is preserved, not reimplemented.
tools/vendor_base.py documents the guarded conversion.
Later changes add automatic rectilinear routes anchored to rendered equipment
and marker content, responsive line styling, and generic equipment SVG artwork.
The release build embeds those reviewed SVGs in a single JavaScript module.
The vendor conversion script describes the initial derivative, not these later
wrapper, routing and packaging changes.
This is not endorsed by the upstream author.

Equipment artwork in this release consists of original generic geometric SVGs,
licensed under Apache-2.0; see assets/equipment/PROVENANCE.md.
Previously staged manufacturer/product artwork with unverified rights has not
been included. No house or vehicle image packs are included.
The code licence does not grant rights to third-party trademarks or user images.
*/

// src/sigenergy-base.js
/*!
 * Copyright 2025-2026 Jean-Yves Avenard
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
var PHOTO = { width: 1676, height: 827, top: 56, bottom: 60, bleed: 0 };
var CAR_FRAME = { at: [430, 242], size: [200, 192] };
var CARS_URL = "";
var GARAGE_URL = "";
var DOUBLE_GARAGE = { at: [245, 68], size: [319, 402], car: [0.80792, -0.01126, 0, 0.89884, -67.32, 19.243] };
var CARS = [
  { art: "carArt", car: "car", image: "car_image", night: "car_image_night", shown: "car_shown", charging: "car_charging" },
  { art: "carArt2", car: "car_2", image: "car_image_2", night: "car_image_night_2", shown: "car_shown_2", charging: "car_charging_2" }
];
var FADE = { topEnd: 140, bottomStart: 533 };
var SCENE = { width: PHOTO.width, height: PHOTO.top + PHOTO.height + PHOTO.bottom, keep: [0, 1676], keepNarrow: [0, 1676], narrowBelow: 560, scale: 1 };
var HOUSE_WEATHER_PATH = "";
var HOUSE_CAR_PATH = "";
var carChargingFlowPower = (plugged, visible, power, preview) => preview && visible ? 1 : plugged && visible && Number.isFinite(power) && power > 0.025 ? power : null;
var GRID_PHASES = ["a", "b", "c"];
var gridPhaseEntities = (inverter, plant) => Object.fromEntries(GRID_PHASES.flatMap((phase) => [
  ...["voltage", "current"].map((kind) => [`grid_phase_${phase}_${kind}`, [`${inverter(phase)}_${kind}`]]),
  [`grid_phase_${phase}_active_power`, [`${plant(phase)}_active_power`]]
]));
var GRID_KINDS = ["voltage", "current", "power", "active_power"];
var GRID_UNITS = { voltage: "V", current: "A", power: "kVA", active_power: "kW", power_factor: "" };
var GRID_NAMES = { voltage: "voltage", current: "current", power: "power", active_power: "grid power" };
var DEFAULT_ENTITIES = {
  pv_power: ["sensor.sigen_plant_pv_power"],
  home_power: ["sensor.sigen_plant_consumed_power"],
  battery_power: ["sensor.sigen_plant_battery_power", "sensor.sigen_inverter_battery_power"],
  battery_soc: ["sensor.sigen_plant_battery_state_of_charge", "sensor.sigen_inverter_battery_state_of_charge"],
  battery_capacity: ["sensor.sigen_plant_rated_energy_capacity"],
  // The SOCs the battery stops charging and discharging at, for its remaining time (disabled by default).
  battery_charge_cut_off_soc: ["sensor.sigen_plant_charge_cut_off_soc", "number.sigen_plant_ess_charge_cut_off_state_of_charge"],
  battery_discharge_cut_off_soc: ["sensor.sigen_plant_discharge_cut_off_soc", "number.sigen_plant_ess_discharge_cut_off_state_of_charge"],
  // The SOC the battery can run down to in a power cut, for its remaining time while idle (disabled by default).
  battery_backup_soc: ["number.sigen_plant_ess_backup_state_of_charge"],
  grid_import_power: ["sensor.sigen_plant_grid_import_power"],
  grid_export_power: ["sensor.sigen_plant_grid_export_power"],
  phase_mode: ["switch.sigen_plant_independent_phase_power_control"],
  // Grid dialog: the inverter's per-phase readings at its AC terminals and the grid sensor's per-phase power (all
  // disabled by default), and the value shown beside GRID with show_grid_voltage (the phases' average voltage when
  // unset).
  grid_voltage: [],
  ...gridPhaseEntities((phase) => `sensor.sigen_inverter_phase_${phase}`, (phase) => `sensor.sigen_plant_grid_phase_${phase}`),
  grid_power_factor: ["sensor.sigen_inverter_power_factor"],
  ac_charger_power: ["sensor.sigen_ac_charger_charging_power"],
  ac_charger_state: ["sensor.sigen_ac_charger_system_state"],
  ac_charger_total_energy: ["sensor.sigen_ac_charger_total_energy_consumed"],
  ac_charger_vehicle_soc: [],
  ac_charger_vehicle_range: [],
  dc_charger_power: ["sensor.sigen_inverter_dc_charger_output_power"],
  dc_charger_state: ["sensor.sigen_inverter_dc_charger_running_state"],
  dc_charger_vehicle_soc: ["sensor.sigen_inverter_dc_charger_vehicle_soc"],
  dc_charger_limit: ["number.sigen_inverter_dc_charger_max_charging_power_limit"],
  // The car shows in the garage while either charger has power, or while this reads on, charging or more than 0.
  car_charging: [],
  // With the double garage, the second car shows in the new bay while the DC charger has power, or while this reads on,
  // charging or more than 0.
  car_charging_2: [],
  // The plant's EVDC counters cover every inverter but are disabled by default; the first inverter's DC charger
  // totals are enabled.
  dc_charger_lifetime_charged_energy: ["sensor.sigen_plant_total_charged_energy_of_the_evdc", "sensor.sigen_inverter_dc_charger_total_charging_capacity"],
  dc_charger_lifetime_discharged_energy: ["sensor.sigen_plant_total_discharged_energy_of_the_evdc", "sensor.sigen_inverter_dc_charger_total_discharging_capacity"],
  // PV Strings dialog: the Sigenergy PV inputs and the third-party PV row, which the Total row adds up. The
  // third-party inverter's energy also counts towards Solar produced and the Energy statistics' solar.
  pv_strings_power: ["sensor.sigen_plant_sigen_pv_power"],
  pv_strings_lifetime_energy: ["sensor.sigen_plant_total_generation_of_self_pv", "sensor.sigen_plant_total_pv_generation", "sensor.sigen_inverter_total_pv_energy"],
  third_party_pv_power: ["sensor.sigen_plant_third_party_pv_power"],
  third_party_pv_daily_energy: ["sensor.sigen_plant_daily_third_party_inverter_energy"],
  third_party_pv_lifetime_energy: ["sensor.sigen_plant_total_generation_of_third_party_inverter"],
  daily_pv_energy: ["sensor.sigen_plant_daily_pv_energy", "sensor.sigen_inverter_daily_pv_energy"],
  daily_grid_import_energy: ["sensor.sigen_plant_daily_grid_import_energy"],
  daily_grid_export_energy: ["sensor.sigen_plant_daily_grid_export_energy"],
  daily_battery_charge_energy: ["sensor.sigen_plant_daily_battery_charge_energy", "sensor.sigen_inverter_daily_charge_energy"],
  // Energy statistics: lifetime counters, whose change per interval feeds the flow estimate.
  stat_pv: ["sensor.sigen_plant_total_pv_generation"],
  stat_battery_charge: ["sensor.sigen_plant_total_charged_energy_of_the_ess"],
  stat_battery_discharge: ["sensor.sigen_plant_total_discharged_energy_of_the_ess"],
  stat_grid_import: ["sensor.sigen_plant_total_imported_energy"],
  stat_grid_export: ["sensor.sigen_plant_total_exported_energy"],
  stat_evac_charge: ["sensor.sigen_plant_total_charged_energy_of_the_evac", "sensor.sigen_ac_charger_total_energy_consumed"],
  daily_battery_discharge_energy: ["sensor.sigen_plant_daily_battery_discharge_energy", "sensor.sigen_inverter_daily_discharge_energy"],
  // Today's solar forecast for all PV, in energy: Forecast.Solar's estimated energy production today, or Solcast's
  // forecast today. The one on the forecast the Energy dashboard uses comes first (_forecastToday).
  solar_forecast_today: ["sensor.energy_production_today", "sensor.solcast_pv_forecast_forecast_today"],
  // The weather shown at the scene's top left: Home Assistant's default (Met.no) forecast entity.
  weather: ["weather.forecast_home", "weather.home"]
};
var SIGENERGY2MQTT_ENTITIES = {
  pv_power: ["sensor.sigen_0_total_pv_power", "sensor.sigen_0_plant_pv_power"],
  // General Load Power is the home without the EV chargers; Total Load Power (and consumed_power, which copies it by
  // default) includes the DC charger. Without General Load Power, HOME is the balance of the other flows.
  home_power: ["sensor.sigen_0_general_load_power"],
  battery_power: ["sensor.sigen_0_plant_battery_power", "sensor.sigen_0_inverter_1_charge_discharge_power"],
  battery_soc: ["sensor.sigen_0_plant_battery_soc", "sensor.sigen_0_inverter_1_battery_soc"],
  battery_capacity: ["sensor.sigen_0_plant_rated_energy_capacity", "sensor.sigen_0_inverter_1_rated_battery_capacity"],
  battery_charge_cut_off_soc: ["number.sigen_0_plant_ess_charge_cut_off_soc"],
  battery_discharge_cut_off_soc: ["number.sigen_0_plant_ess_discharge_cut_off_soc"],
  battery_backup_soc: ["number.sigen_0_plant_ess_backup_soc"],
  grid_import_power: ["sensor.sigen_0_grid_sensor_import_power"],
  grid_export_power: ["sensor.sigen_0_grid_sensor_export_power"],
  phase_mode: ["switch.sigen_0_plant_independent_phase_power_control"],
  grid_voltage: [],
  ...gridPhaseEntities((phase) => `sensor.sigen_0_inverter_1_phase_${phase}`, (phase) => `sensor.sigen_0_plant_grid_phase_${phase}`),
  grid_power_factor: ["sensor.sigen_0_inverter_1_power_factor"],
  ac_charger_power: ["sensor.sigen_0_ac_charger_1_charging_power", "sensor.sigen_0_ac_charger_2_charging_power", "sensor.sigen_0_ac_charger_1_rated_charging_power", "sensor.sigen_0_ac_charger_2_rated_charging_power"],
  ac_charger_state: ["sensor.sigen_0_ac_charger_1_running_state", "sensor.sigen_0_ac_charger_2_running_state"],
  ac_charger_total_energy: ["sensor.sigen_0_ac_charger_1_total_energy_consumed", "sensor.sigen_0_ac_charger_2_total_energy_consumed"],
  ac_charger_vehicle_soc: [],
  ac_charger_vehicle_range: [],
  dc_charger_power: ["sensor.sigen_0_dc_charger_1_output_power"],
  dc_charger_state: ["sensor.sigen_0_dc_charger_1_running_state"],
  dc_charger_vehicle_soc: ["sensor.sigen_0_dc_charger_1_vehicle_soc"],
  dc_charger_limit: ["number.sigen_0_dc_charger_1_max_charging_power_limit"],
  car_charging: [],
  car_charging_2: [],
  dc_charger_lifetime_charged_energy: ["sensor.sigen_0_evdc_total_charge_energy", "sensor.sigen_0_si_evdc_total_charge_energy", "sensor.sigen_0_dc_charger_1_total_charging_capacity"],
  dc_charger_lifetime_discharged_energy: ["sensor.sigen_0_evdc_total_discharge_energy", "sensor.sigen_0_si_evdc_total_discharge_energy", "sensor.sigen_0_dc_charger_1_total_discharging_capacity"],
  // plant_pv_power is the Sigenergy PV alone; total_pv_power, total_daily_pv_energy and lifetime_pv_energy add the
  // third-party inverter.
  pv_strings_power: ["sensor.sigen_0_plant_pv_power", "sensor.sigen_0_inverter_1_pv_power"],
  pv_strings_lifetime_energy: ["sensor.sigen_0_si_total_self_pv_generation", "sensor.sigen_0_plant_lifetime_pv_energy", "sensor.sigen_0_inverter_1_lifetime_pv_energy"],
  third_party_pv_power: ["sensor.sigen_0_third_party_pv_power"],
  third_party_pv_daily_energy: [],
  third_party_pv_lifetime_energy: ["sensor.sigen_0_third_party_pv_lifetime_production", "sensor.sigen_0_si_total_third_party_pv_generation"],
  daily_pv_energy: ["sensor.sigen_0_total_daily_pv_energy", "sensor.sigen_0_daily_pv_energy", "sensor.sigen_0_inverter_1_daily_pv_energy"],
  daily_grid_import_energy: ["sensor.sigen_0_grid_sensor_daily_import_energy"],
  daily_grid_export_energy: ["sensor.sigen_0_grid_sensor_daily_export_energy"],
  daily_battery_charge_energy: ["sensor.sigen_0_daily_charge_energy", "sensor.sigen_0_inverter_1_daily_charge_energy"],
  // The plant's lifetime counters come first; the Statistics Interface (si_) ones restart from 0 when the firmware
  // gains that interface. lifetime_pv_energy, the plant's PV plus the third-party inverter's, is enabled by default;
  // plant_lifetime_pv_energy and the si_ counters are not.
  stat_pv: ["sensor.sigen_0_lifetime_pv_energy", "sensor.sigen_0_plant_lifetime_pv_energy", "sensor.sigen_0_si_total_self_pv_generation", "sensor.sigen_0_inverter_1_lifetime_pv_energy"],
  stat_battery_charge: ["sensor.sigen_0_accumulated_charge_energy", "sensor.sigen_0_si_total_charged_energy"],
  stat_battery_discharge: ["sensor.sigen_0_accumulated_discharge_energy", "sensor.sigen_0_si_total_discharged_energy"],
  stat_grid_import: ["sensor.sigen_0_grid_sensor_lifetime_import_energy", "sensor.sigen_0_si_total_imported_energy"],
  stat_grid_export: ["sensor.sigen_0_grid_sensor_lifetime_export_energy", "sensor.sigen_0_si_total_exported_energy"],
  stat_evac_charge: ["sensor.sigen_0_si_total_ev_ac_charged_energy", "sensor.sigen_0_ac_charger_1_total_energy_consumed", "sensor.sigen_0_ac_charger_2_total_energy_consumed"],
  daily_battery_discharge_energy: ["sensor.sigen_0_daily_discharge_energy", "sensor.sigen_0_inverter_1_daily_discharge_energy"],
  solar_forecast_today: DEFAULT_ENTITIES.solar_forecast_today,
  weather: DEFAULT_ENTITIES.weather
};
var PV_KEYS = ["voltage", "current", "power", "daily_energy", "accumulated_energy"];
var AC_CONNECTED = /* @__PURE__ */ new Set(["reserving", "preparing", "ev_ready", "ev ready", "charging", "charger and ev not ready", "charger ready; ev not ready", "charger not ready; ev ready"]);
var DC_CONNECTED = /* @__PURE__ */ new Set(["occupied", "preparing", "preparing_comm", "preparing_insulation", "charging", "scheduled", "ended", "discharging"]);
var dcStateKey = (state) => state?.toLowerCase().split(" (")[0].trim().replace(/ /g, "_");
var OVERHEAD_KEY = "customisable-solar-card-battery-overhead";
var BATTERY_KEYS = /* @__PURE__ */ new Set([
  "battery_power",
  "battery_soc",
  "battery_capacity",
  "battery_charge_cut_off_soc",
  "battery_discharge_cut_off_soc",
  "battery_backup_soc",
  "daily_battery_charge_energy",
  "daily_battery_discharge_energy",
  "stat_battery_charge",
  "stat_battery_discharge"
]);
var BACKENDS = {
  sigenergy_local_modbus: { entities: DEFAULT_ENTITIES, pvString: (n, key) => `sensor.sigen_inverter_pv${n}_${key}` },
  sigenergy2mqtt: { entities: SIGENERGY2MQTT_ENTITIES, homeBalance: true, pvString: (n, key) => `sensor.sigen_0_inverter_1_pv${n}_${key === "accumulated_energy" ? "lifetime_energy" : key}` }
};
var SIGEN_ONLY_PV = /* @__PURE__ */ new Set([
  "sensor.sigen_plant_daily_pv_energy",
  "sensor.sigen_inverter_daily_pv_energy",
  "sensor.sigen_plant_total_pv_generation",
  "sensor.sigen_0_daily_pv_energy",
  "sensor.sigen_0_inverter_1_daily_pv_energy",
  "sensor.sigen_0_plant_lifetime_pv_energy",
  "sensor.sigen_0_si_total_self_pv_generation",
  "sensor.sigen_0_inverter_1_lifetime_pv_energy"
]);
var DAILY_TILES = [
  ["dayPv", "daily_pv_energy", "Solar produced", "third_party_pv_daily_energy", "stat_pv", "third_party_pv_lifetime_energy"],
  ["dayImport", "daily_grid_import_energy", "Grid imported", null, "stat_grid_import"],
  ["dayExport", "daily_grid_export_energy", "Grid exported", null, "stat_grid_export"],
  ["dayCharge", "daily_battery_charge_energy", "Battery charged", null, "stat_battery_charge"],
  ["dayDischarge", "daily_battery_discharge_energy", "Battery discharged", null, "stat_battery_discharge"]
];
var FLOWS = {
  solarFlow: "M820 200 C820 226 775 224 775 250 V359",
  // Extend the original solar endpoint without changing the approved solar path.
  solarLink: "M775 359 V470 Q775 482 763 482 H362 Q350 482 350 494 V564 Q350 576 338 576 H300",
  inverterFlow: "M335 620 H370",
  batteryFlow: "M300 660 V686",
  homeFlow: "M370 620 H380 Q392 620 392 608 V250 Q392 238 380 238 H290",
  gridFlow: "M370 620 V808 Q370 820 358 820 H40 Q28 820 28 832 V844",
  acFlow: "M370 620 H380 Q392 620 392 608 V578 Q392 566 404 566 H1168 Q1180 566 1180 578 V707 H1188",
  carChargeFlow: "M1217 748 V912 Q1217 924 1205 924 H1008 Q996 924 996 912 V900"
};
var BRANCHES = { solarLink: "solarFlow" };
var GATEWAY_ENDS = { inverterFlow: "end", homeFlow: "start", gridFlow: "start" };
var PULSE = { speed: [110, 65], length: 130 };
var LEADERS = ["M820 18 V200", "M290 140 V238", "M342 734 H380 Q392 734 392 722 V682 Q392 670 404 670 H408", "M28 844 V928"];
var READINGS = {
  pv: [832, 16, "top"],
  home: [292, 140, "top"],
  battery: [416, 645, "top"],
  grid: [40, 844, "top"],
  lower: { left: 724, columns: [724, 1030], bottom: 628, start: 563 },
  chargers: [1256, 1256]
};
var CHART_SERIES = [
  { key: "pv_power", color: "var(--c-solar)", name: "Solar" },
  { key: "battery_power", color: "var(--c-battery)", name: "Battery", negate: true },
  { key: "grid_import_power", color: "var(--c-grid)", name: "Grid" },
  { key: "grid_export_power", color: "var(--c-grid)", name: "Grid", negate: true },
  { key: "ac_charger_power", color: "var(--c-ac)", name: "EVAC", optional: true, negate: true },
  { key: "dc_charger_power", color: "var(--c-dc)", name: "EVDC", optional: true, negate: true },
  { key: "home_power", color: "var(--c-home)", name: "Home", negate: true }
];
var PV_COLORS = [0, 1, 2, 3, 4, 5].map((i) => `var(--pv${i})`);
var STYLES = {
  night: {
    "fg": "#edf3f6",
    "sub": "#96a5af",
    "card": "#11191d",
    "card-line": "#343b44",
    "panel": "#222831",
    "panel-line": "#35414a",
    "tile": "#2a323d",
    "tile-hover": "#323b47",
    "tile-sub": "#aabac5",
    "heading": "#d5e5e8",
    "bar": "#45515c",
    "bar-fill": "linear-gradient(90deg,#49b5ac,#9ee4db)",
    "pill": "#343b46",
    "pill-fg": "#b8c3ce",
    "legend": "#abb9c2",
    "muted": "#8f9ea8",
    "icon": "#b3c0c9",
    "load-bar": "#3a4550",
    "load-fill": "#b6d8db",
    "other-line": "#3f4c56",
    "other-fill": "#5b6872",
    "tip": "rgba(17,25,29,.94)",
    "tip-line": "#3f4c56",
    "tip-shadow": "#0008",
    "dialog": "#1a2227",
    "dialog-line": "#35414a",
    "grid": "#43505a",
    "axis": "#a5b3bf",
    "cursor": "#9fb0bb",
    "dot-edge": "#11191d",
    "scene": "#11191d",
    "fade": "#11191d",
    "fade-opacity": 1,
    "fade-left": 0.7,
    "node-fg": "#edf3f6",
    "node-sub": "#d0dade",
    "node-em": "#a5ecd9",
    "node-shadow": "0 1px 2px #000,0 2px 10px #000c",
    "leader": "rgba(225,234,236,.55)",
    "wire-on": "rgba(99,214,193,.85)",
    "comet": "#8ff5e1",
    "c-solar": "#ead66c",
    "c-battery": "#69d4d1",
    "c-grid": "#8d8bff",
    "c-ac": "#efa66a",
    "c-dc": "#c28aff",
    "c-home": "#c7d8df",
    "sk-evdc": "#f0b44c",
    "sk-evac": "#d9726a",
    "sk-load": "#9a6cf0",
    "pv0": "#6bd36b",
    "pv1": "#5fd4dc",
    "pv2": "#6a78f0",
    "pv3": "#a868f0",
    "pv4": "#efa66a",
    "pv5": "#ead66c",
    "pv-third": "#c9ced6"
  },
  day: {
    "fg": "#1f2733",
    "sub": "#6c7a89",
    "card": "linear-gradient(180deg,#d6f4f3,#e9f5fa 45%,#f5f9fc)",
    "card-line": "#d3e3ec",
    "panel": "rgba(255,255,255,.8)",
    "panel-line": "#e0eaf1",
    "tile": "#edf3f8",
    "tile-hover": "#e2ecf4",
    "tile-sub": "#6c7a89",
    "heading": "#2b3744",
    "bar": "#d9e5ed",
    "bar-fill": "linear-gradient(90deg,#1fc2bc,#6fe0d6)",
    "pill": "#e6eef4",
    "pill-fg": "#5d6c7b",
    "legend": "#5d6c7b",
    "muted": "#7a8794",
    "icon": "#5d6c7b",
    "load-bar": "#d5e1ea",
    "load-fill": "#3fb6c6",
    "other-line": "#c3d2dd",
    "other-fill": "#9fb0bd",
    "tip": "rgba(255,255,255,.96)",
    "tip-line": "#d3e0ea",
    "tip-shadow": "#3b536a30",
    "dialog": "#f7fafc",
    "dialog-line": "#d3e0ea",
    "grid": "#d0dce5",
    "axis": "#7a8794",
    "cursor": "#7a8794",
    "dot-edge": "#fff",
    "scene": "#e4f2f7",
    "fade": "#0e1b26",
    "fade-opacity": 0.7,
    "fade-left": 0.6,
    "node-fg": "#fff",
    "node-sub": "#f2f6f8",
    "node-em": "#c4f6ea",
    "node-shadow": "0 0 2px #000c,0 1px 3px #000,0 2px 10px #000d",
    "leader": "rgba(255,255,255,.7)",
    "wire-on": "rgba(18,184,166,.9)",
    "comet": "#5eead4",
    "c-solar": "#e2a900",
    "c-battery": "#14b3ac",
    "c-grid": "#6f6df2",
    "c-ac": "#ea8a3c",
    "c-dc": "#a35ff0",
    "c-home": "#6b7f8c",
    "sk-evdc": "#e39a1b",
    "sk-evac": "#d4584f",
    "sk-load": "#7f4ee0",
    "pv0": "#3fb83f",
    "pv1": "#14b5c0",
    "pv2": "#5465e8",
    "pv3": "#9b52e8",
    "pv4": "#ea8a3c",
    "pv5": "#e2a900",
    "pv-third": "#7d8796"
  }
};
var styleVars = (style) => Object.entries(STYLES[style]).map(([name, value]) => `--${name}:${value}`).join(";");
var COMET_LAYERS = [1, 0.78, 0.56, 0.36, 0.18];
var STAT_SOURCES = [
  { name: "SOLAR", color: "var(--c-solar)", key: "stat_pv", third: "third_party_pv_lifetime_energy", caption: "Solar" },
  { name: "BATTERY", color: "var(--c-battery)", key: "stat_battery_discharge", caption: "Battery" },
  { name: "EVDC", color: "var(--sk-evdc)", key: "dc_charger_lifetime_discharged_energy", caption: "EVDC" },
  { name: "GRID", color: "var(--c-grid)", key: "stat_grid_import", caption: "Imported" }
];
var STAT_SINKS = [
  { name: "BATTERY", color: "var(--c-battery)", key: "stat_battery_charge", caption: "Charged" },
  { name: "EVDC", color: "var(--sk-evdc)", key: "dc_charger_lifetime_charged_energy", caption: "EVDC Charged" },
  { name: "LOAD", color: "var(--sk-load)", key: null, caption: "Load" },
  { name: "EVAC", color: "var(--sk-evac)", key: "stat_evac_charge", caption: "EVAC Charged" },
  { name: "GRID", color: "var(--c-grid)", key: "stat_grid_export", caption: "Exported" }
];
var STAT_AFFINITY = [
  [0.7921, 1, 0.0609, 0.0208, 0.0303],
  [0, 87.6811, 0.108, 0.0151, 49e-4],
  [0.02, 0, 0.02, 0.02, 0.02],
  [0.0247, 0.0192, 0.1678, 0.0631, 0]
];
var STAT_RANGES = ["Day", "Week", "Month", "Year", "Lifetime"];
var SOLO_RANGES = ["Day", "Last 7 days", "Week", "Month", "Year", "Lifetime"];
var PERIODS = { day: "Day", last_7_days: "Last 7 days", week: "Week", month: "Month", year: "Year", lifetime: "Lifetime" };
var DAILY_BARS = /* @__PURE__ */ new Set(["Week", "Last 7 days", "Month"]);
var PARTS = ["scene", "battery", "tiles", "metrics", "sankey"];
var BAR_SERIES = [
  { name: "Solar", color: "var(--c-solar)", source: true, at: 0 },
  { name: "Discharged", color: "var(--c-battery)", source: true, at: 1 },
  { name: "EVDC Discharged", color: "var(--sk-evdc)", source: true, at: 2 },
  { name: "Imported", color: "var(--c-grid)", source: true, at: 3 },
  { name: "Charged", color: "color-mix(in srgb, var(--c-battery) 62%, #000)", at: 0 },
  { name: "EVDC Charged", color: "color-mix(in srgb, var(--sk-evdc) 62%, #000)", at: 1 },
  { name: "Exported", color: "color-mix(in srgb, var(--c-grid) 62%, #000)", at: 4 },
  { name: "Load", color: "var(--sk-load)", at: 2 },
  { name: "EVAC Charged", color: "var(--sk-evac)", at: 3 }
];
var WX_CLOUD = '<rect x="10" y="36" width="46" height="16" rx="8"/><circle cx="24" cy="37" r="10"/><circle cx="37" cy="32" r="13"/><circle cx="48" cy="40" r="8"/>';
var WX_PARTS = {
  sun: '<circle cx="32" cy="32" r="17" fill="url(#wxSun)"/>',
  sunBehind: '<circle cx="23" cy="24" r="13" fill="url(#wxSun)"/>',
  moon: '<path d="M38 12A21 21 0 1 0 54 44A17 17 0 0 1 38 12Z" fill="url(#wxMoon)"/>',
  moonBehind: '<path d="M27 9A15 15 0 1 0 39 32A12 12 0 0 1 27 9Z" fill="url(#wxMoon)"/>',
  cloud: `<g fill="url(#wxCloud)" filter="url(#wxShadow)">${WX_CLOUD}</g>`,
  cloudBack: `<g fill="url(#wxCloudBack)" transform="translate(-6 -10) scale(.9)">${WX_CLOUD}</g>`,
  cloudHigh: `<g fill="url(#wxCloud)" filter="url(#wxShadow)" transform="translate(0 -10)">${WX_CLOUD}</g>`,
  cloudDark: `<g fill="url(#wxCloudDark)" filter="url(#wxShadow)" transform="translate(0 -10)">${WX_CLOUD}</g>`,
  rain: '<path d="M23 47l-3 7M33 47l-3 7M43 47l-3 7" stroke="#3d9cff" stroke-width="3.2" stroke-linecap="round"/>',
  pour: '<path d="M20 46l-4 10M28 46l-4 10M36 46l-4 10M44 46l-4 10" stroke="#2f7fe0" stroke-width="3.2" stroke-linecap="round"/>',
  snow: '<g fill="#fff" stroke="#8fc3ec" stroke-width="1.2"><circle cx="22" cy="51" r="3"/><circle cx="32" cy="56" r="3"/><circle cx="42" cy="51" r="3"/></g>',
  sleet: '<path d="M25 47l-3 7M41 47l-3 7" stroke="#3d9cff" stroke-width="3.2" stroke-linecap="round"/><circle cx="32" cy="54" r="3" fill="#fff" stroke="#8fc3ec" stroke-width="1.2"/>',
  hail: '<g fill="#eef6ff" stroke="#7fa6c8" stroke-width="1.4"><circle cx="22" cy="50" r="3.4"/><circle cx="32" cy="56" r="3.4"/><circle cx="42" cy="50" r="3.4"/></g>',
  bolt: '<path d="M35 38L25 53H32L28 63L42 46H35L39 38Z" fill="#ffc21a" stroke="#e59b00" stroke-width="1" stroke-linejoin="round"/>',
  boltRain: '<path d="M20 47l-3 7M46 47l-3 7" stroke="#3d9cff" stroke-width="3.2" stroke-linecap="round"/><path d="M35 38L25 53H32L28 63L42 46H35L39 38Z" fill="#ffc21a" stroke="#e59b00" stroke-width="1" stroke-linejoin="round"/>',
  fog: '<path d="M14 48H50M20 55H44" stroke="#aab6c4" stroke-width="3.2" stroke-linecap="round"/>',
  wind: '<path d="M8 26H38A6 6 0 1 0 32 20M8 36H48A6 6 0 1 1 42 42M14 46H30" fill="none" stroke="#9fb3c8" stroke-width="3.6" stroke-linecap="round"/>',
  windLow: '<path d="M10 52H40A5 5 0 1 1 35 57M16 60H30" fill="none" stroke="#9fb3c8" stroke-width="3" stroke-linecap="round"/>',
  alert: '<circle cx="32" cy="32" r="20" fill="#ff8a3d"/><path d="M32 21V35" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="43" r="3" fill="#fff"/>'
};
var WX_CONDITIONS = {
  sunny: { day: ["sun"], night: ["moon"] },
  "clear-night": { day: ["moon"] },
  partlycloudy: { day: ["sunBehind", "cloud"], night: ["moonBehind", "cloud"] },
  cloudy: { day: ["cloudBack", "cloud"] },
  fog: { day: ["cloudHigh", "fog"] },
  rainy: { day: ["cloudHigh", "rain"] },
  pouring: { day: ["cloudDark", "pour"] },
  snowy: { day: ["cloudHigh", "snow"] },
  "snowy-rainy": { day: ["cloudHigh", "sleet"] },
  hail: { day: ["cloudHigh", "hail"] },
  lightning: { day: ["cloudDark", "bolt"] },
  "lightning-rainy": { day: ["cloudDark", "boltRain"] },
  windy: { day: ["wind"] },
  "windy-variant": { day: ["cloudHigh", "windLow"] },
  exceptional: { day: ["alert"] }
};
var WX_DEFS = `<defs>
    <radialGradient id="wxSun" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffe680"/><stop offset=".6" stop-color="#ffc21a"/><stop offset="1" stop-color="#ffa000"/></radialGradient>
    <linearGradient id="wxMoon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#f5cf62"/></linearGradient>
    <linearGradient id="wxCloud" gradientUnits="userSpaceOnUse" x1="0" y1="18" x2="0" y2="52"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dde5ef"/></linearGradient>
    <linearGradient id="wxCloudBack" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="45"><stop offset="0" stop-color="#e3e9f1"/><stop offset="1" stop-color="#b9c4d2"/></linearGradient>
    <linearGradient id="wxCloudDark" gradientUnits="userSpaceOnUse" x1="0" y1="18" x2="0" y2="52"><stop offset="0" stop-color="#b9c3d0"/><stop offset="1" stop-color="#7e8a9a"/></linearGradient>
    <filter id="wxShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#42566e" flood-opacity=".35"/></filter>
  </defs>`;
var weatherIcon = (condition, day) => {
  const icon = WX_CONDITIONS[condition];
  if (!icon) return "";
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${WX_DEFS}${(day ? icon.day : icon.night ?? icon.day).map((part) => WX_PARTS[part]).join("")}</svg>`;
};
var STAT_PERIODS = { Day: "5minute", Week: "hour", "Last 7 days": "hour", Month: "hour", Year: "day", Lifetime: "day" };
var allocateFlows = (sources, sinks) => {
  const flows = sources.map(() => sinks.map(() => 0));
  const supply = sources.reduce((a, b) => a + b, 0), demand = sinks.reduce((a, b) => a + b, 0);
  if (supply <= 1e-9 || demand <= 1e-9) return flows;
  const wanted = sinks.map((v) => v * supply / demand);
  sources.forEach((source, i) => wanted.forEach((sink, j) => {
    flows[i][j] = source > 0 && sink > 0 ? STAT_AFFINITY[i][j] : 0;
  }));
  for (let pass = 0; pass < 60; pass++) {
    flows.forEach((row, i) => {
      const total = row.reduce((a, b) => a + b, 0);
      if (total > 0) row.forEach((_, j) => {
        row[j] *= sources[i] / total;
      });
    });
    wanted.forEach((sink, j) => {
      const total = flows.reduce((a, row) => a + row[j], 0);
      if (total > 0) flows.forEach((row) => {
        row[j] *= sink / total;
      });
    });
  }
  return flows;
};
var zoneFormats = /* @__PURE__ */ new Map();
var zoneParts = (t, zone) => {
  let format = zoneFormats.get(zone);
  if (!format) zoneFormats.set(zone, format = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }));
  const p = Object.fromEntries(format.formatToParts(t).map((part) => [part.type, Number(part.value)]));
  return { y: p.year, m: p.month - 1, d: p.day, h: p.hour, min: p.minute, s: p.second };
};
var zoneDate = (zone, y, m, d, h = 0) => {
  const wall = Date.UTC(y, m, d, h);
  let t = wall;
  for (let i = 0; i < 2; i++) {
    const p = zoneParts(t, zone);
    t = wall - (Date.UTC(p.y, p.m, p.d, p.h, p.min, p.s) - t);
  }
  return new Date(t);
};
var zoneMidnight = (t, zone) => {
  const { y, m, d } = zoneParts(t, zone);
  return zoneDate(zone, y, m, d);
};
var statWindow = (range, date, zone) => {
  const { y, m, d } = zoneParts(date, zone), at = (...fields) => zoneDate(zone, ...fields);
  if (range === "Day") return [at(y, m, d), at(y, m, d + 1)];
  if (range === "Week") {
    const start = d - (new Date(Date.UTC(y, m, d)).getUTCDay() + 6) % 7;
    return [at(y, m, start), at(y, m, start + 7)];
  }
  if (range === "Last 7 days") return [at(y, m, d - 6), at(y, m, d + 1)];
  if (range === "Month") return [at(y, m, 1), at(y, m + 1, 1)];
  if (range === "Year") return [at(y, 0, 1), at(y + 1, 0, 1)];
  return [at(2015, 0, 1), /* @__PURE__ */ new Date()];
};
var statStep = (range, date, direction, zone) => {
  const { y, m, d } = zoneParts(date, zone);
  if (range === "Day") return zoneDate(zone, y, m, d + direction);
  if (range === "Week" || range === "Last 7 days") return zoneDate(zone, y, m, d + 7 * direction);
  if (range === "Month") return zoneDate(zone, y, m + direction, 1);
  return zoneDate(zone, y + direction, 0, 1);
};
var statLabel = (range, date, zone, format = { order: "YMD", sep: "-" }) => {
  const [start, end] = statWindow(range, date, zone);
  const day = (t, fields = format.order) => {
    const { y, m, d } = zoneParts(t, zone), parts = { Y: format.short ? String(y).slice(-2) : String(y), M: String(m + 1).padStart(2, "0"), D: String(d).padStart(2, "0") };
    return [...fields].map((field) => parts[field]).join(format.sep);
  };
  if (range === "Day") return day(start);
  if (range === "Week" || range === "Last 7 days") return `${day(start)} – ${day(new Date(end - 1))}`;
  if (range === "Month") return day(start, format.order.replace("D", ""));
  return range === "Year" ? String(zoneParts(start, zone).y) : "Lifetime";
};
var DATE_FORMAT = /^(DD|MM|YYYY|YY)([^A-Za-z0-9])(DD|MM|YYYY|YY)\2(DD|MM|YYYY|YY)$/;
var formatPower = (kw) => {
  const watts = Math.round(Math.abs(kw) * 1e3);
  if (watts < 1e3) return `${watts} W`;
  const k = Math.abs(kw);
  return k < 999.995 ? `${k.toFixed(2)} kW` : `${(k / 1e3).toFixed(2)} MW`;
};
var lowerStyle = "left:0;top:0;width:100%;height:100%;pointer-events:none";
var SigenergyFlowCard = class extends HTMLElement {
  // The parts this card shows, and its defaults over the main card's; the standalone cards change both.
  static tag = "customisable-solar-card";
  static parts = PARTS;
  static defaults = {};
  static size = 12;
  static getStubConfig() {
    return {
      type: `custom:${this.tag}`
    };
  }
  get _solo() {
    return this.constructor.parts.length === 1;
  }
  setConfig(config) {
    const backend = config.sigenergy_backend ?? "sigenergy_local_modbus";
    if (!Object.hasOwn(BACKENDS, backend)) throw new Error(`Unknown sigenergy_backend "${backend}". Valid values: ${Object.keys(BACKENDS).join(", ")}`);
    if (config.theme !== void 0 && !["auto", "light", "dark"].includes(config.theme)) throw new Error(`Unknown theme "${config.theme}". Valid values: auto, light, dark`);
    if (config.garage !== void 0 && !["auto", "single", "double"].includes(config.garage)) throw new Error(`Unknown garage "${config.garage}". Valid values: auto, single, double`);
    for (const keys of CARS) {
      const shown = config[keys.shown], car = config[keys.car];
      if (shown !== void 0 && !["auto", true, false].includes(shown) && !/^binary_sensor\.[a-z0-9_]+$/.test(shown))
        throw new Error(`Unknown ${keys.shown} "${shown}". Valid values: auto, true, false or a binary_sensor entity`);
      for (const key of [keys.image, keys.night])
        if (config[key] !== void 0 && config[key] !== null && typeof config[key] !== "string") throw new Error(`${key} must be an image URL`);
      if (car !== void 0 && car !== null && !/^([a-z0-9-]+|[a-z_]+\.[a-z0-9_]+)$/.test(car))
        throw new Error(`${keys.car} must be the name of a car in the card's cars folder, e.g. byd-atto3-orange, or an entity whose state is one`);
    }
    const dateFormat = DATE_FORMAT.exec(config.date_format ?? "auto");
    if (config.date_format !== void 0 && config.date_format !== "auto" && !(dateFormat && (/* @__PURE__ */ new Set([dateFormat[1][0], dateFormat[3][0], dateFormat[4][0]])).size === 3))
      throw new Error(`Unknown date_format "${config.date_format}". Valid values: auto, or DD, MM and YYYY (or YY) in any order with one separator, e.g. DD/MM/YYYY`);
    const periods = Object.keys(PERIODS).filter((period) => this._solo || PERIODS[period] !== "Last 7 days");
    if (config.period !== void 0 && !periods.includes(config.period)) throw new Error(`Unknown period "${config.period}". Valid values: ${periods.join(", ")}`);
    const entities = config.entities ?? {};
    if (typeof entities !== "object" || Array.isArray(entities)) throw new Error("entities must be a mapping of key: entity_id");
    for (const [key, value] of Object.entries(entities)) {
      if (!(key in DEFAULT_ENTITIES)) throw new Error(`Unknown entities key "${key}". Valid keys: ${Object.keys(DEFAULT_ENTITIES).join(", ")}`);
      if (value !== false && value !== null && (typeof value !== "string" || !value.includes("."))) throw new Error(`entities.${key} must be an entity ID or false`);
    }
    const tap = config.tap_action;
    if (tap !== void 0 && tap !== null && (typeof tap !== "object" || Array.isArray(tap) || typeof tap.action !== "string")) throw new Error("tap_action must be a Home Assistant action, e.g. { action: navigate, navigation_path: /energy }");
    if (config.home_entities !== void 0 && config.home_entities !== false && config.home_entities !== null && !Array.isArray(config.home_entities)) throw new Error("home_entities must be a list of entities or false");
    this.config = {
      pv_strings: ["PV1", "PV2", "PV3", "PV4"],
      home_entities: [],
      battery_present: true,
      show_lifetime: true,
      show_phase_mode: false,
      show_grid_voltage: false,
      garage: "auto",
      car_shown: "auto",
      car: null,
      car_image: null,
      car_image_night: null,
      car_shown_2: "auto",
      car_2: null,
      car_image_2: null,
      car_image_night_2: null,
      grid_phases: null,
      title: "Sigenergy",
      name: "My Home",
      show_energy_statistics: true,
      show_forecast: true,
      theme: "auto",
      debug_energy_statistics: false,
      period: "day",
      show_period_picker: true,
      tap_action: null,
      date_format: "auto",
      ...this.constructor.defaults,
      ...config,
      sigenergy_backend: backend
    };
    this._backend = BACKENDS[backend];
    this._shown = new Set(this.constructor.parts);
    this._pv = this.config.pv_strings.map((item, i) => {
      const object3 = typeof item === "object" && item !== null;
      const pv = { name: (object3 ? item.name : item) ?? `PV${i + 1}` };
      for (const key of PV_KEYS) pv[key] = object3 ? typeof item[key] === "string" ? item[key] : null : this._backend.pvString(i + 1, key);
      return pv;
    });
    this._build();
    if (this.isConnected && !this._flowFrame) this._startFlowAnimation();
  }
  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    if (!this.root)
      return;
    this._update();
    this._updateSunTimes();
    this._updateScene();
    if (this._shown.has("scene")) this._updateWeather();
    if (Date.now() - (this._energyDevicesAt ?? 0) > 36e5) this._loadEnergyDevices();
    const today = (/* @__PURE__ */ new Date()).toLocaleDateString("en-CA", { timeZone: this._zone });
    if (!previous || this._day !== today) {
      this._day = today;
      if (this._stat?.follow) this._stat.date = /* @__PURE__ */ new Date();
      if (this._shown.has("tiles") || this._shown.has("metrics")) this._loadForecast();
      if (this._shown.has("tiles")) this._loadForecastWeek();
      this._loadView();
    }
  }
  getCardSize() {
    return this.constructor.size;
  }
  _build() {
    if (this._flowFrame) {
      cancelAnimationFrame(this._flowFrame);
      this._flowFrame = null;
    }
    if (!this.shadowRoot)
      this.attachShadow({
        mode: "open"
      });
    const battery = this.config.battery_present;
    const legend = [...new Map(CHART_SERIES.filter((s) => battery || !BATTERY_KEYS.has(s.key)).map((s) => [s.name, s])).values()].map((s) => `<span id="legend${s.name}"><i class="dot" style="background:${s.color}"></i>${s.name}</span>`).join("") + '<span id="legendForecast" hidden><i class="dash"></i>Forecast</span>';
    const head = (id, title) => `<div class="dlg-head"><h2 id="${id}Title">${title}</h2><button title="Close" aria-label="Close">✕</button></div>`;
    const comets = (id) => COMET_LAYERS.map(() => `<path class="comet" d="${this._layout.FLOWS[id]}"/>`).join("");
    const flows = Object.keys(this._layout.FLOWS).map((id) => `<g class="flow" id="${id}"><path class="wire" d="${this._layout.FLOWS[id]}"/><path class="glow" d="${this._layout.FLOWS[id]}"/>${comets(id)}</g>`).join("");
    const fixed = this.config.show_period_picker ? "" : " hidden", solo = this._solo, [part] = this.constructor.parts;
    const picker = `<div class="statbar${fixed && " fixed"}"><div class="statnav"><button id="statPrev" title="Previous" aria-label="Previous"${fixed}>‹</button><span id="statDate">—</span><button id="statNext" title="Next" aria-label="Next"${fixed}>›</button></div><select class="statrange" id="statRange" aria-label="Range"${fixed}>${(solo ? SOLO_RANGES : STAT_RANGES).map((range) => `<option>${range}</option>`).join("")}</select></div>`;
    const scene = `<section class="scene" id="scene"><div class="plane" id="plane">
        <svg viewBox="0 0 ${this._layout.SCENE.width} ${this._layout.SCENE.height}" preserveAspectRatio="none" aria-label="Energy flow between equipment">
          <defs>
            <linearGradient id="fadeTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="fade" stop-opacity=".6"/><stop offset=".5" class="fade" stop-opacity=".35"/><stop offset="1" class="fade" stop-opacity="0"/></linearGradient>
            <linearGradient id="fadeBottom" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="fade" stop-opacity="0"/><stop offset=".45" class="fade" stop-opacity=".4"/><stop offset="1" class="fade" stop-opacity=".65"/></linearGradient>
            <linearGradient id="fadeLeft" x1="0" y1="0" x2="1" y2="0"><stop offset="0" class="fade" style="stop-opacity:var(--fade-left)"/><stop offset="1" class="fade" stop-opacity="0"/></linearGradient>
          </defs>
          <image class="photo" href="${this._layout.ARTWORK["house_day.png"].href}" x="0" y="${-this._layout.PHOTO.bleed}" width="${this._layout.SCENE.width}" height="${this._layout.SCENE.height + 2 * this._layout.PHOTO.bleed}" preserveAspectRatio="xMidYMid meet"/>
          <image id="garageArt" display="none" href="${this._layout.ARTWORK["garage_day.png"].href}" x="${this._layout.ARTWORK["garage_day.png"].at[0]}" y="${this._layout.PHOTO.top + this._layout.ARTWORK["garage_day.png"].at[1]}" width="${this._layout.ARTWORK["garage_day.png"].size[0]}" height="${this._layout.ARTWORK["garage_day.png"].size[1]}" preserveAspectRatio="none"/>
          <image id="doubleArt" display="none" x="${this._layout.DOUBLE_GARAGE.at[0]}" y="${this._layout.PHOTO.top + this._layout.DOUBLE_GARAGE.at[1]}" width="${this._layout.DOUBLE_GARAGE.size[0]}" height="${this._layout.DOUBLE_GARAGE.size[1]}" preserveAspectRatio="none"/>
          <image id="carArt" display="none" x="${this._layout.CAR_FRAME.at[0]}" y="${this._layout.PHOTO.top + this._layout.CAR_FRAME.at[1]}" width="${this._layout.CAR_FRAME.size[0]}" height="${this._layout.CAR_FRAME.size[1]}" preserveAspectRatio="none"/>
          <image id="carArt2" display="none" x="${this._layout.CAR_FRAME.at[0]}" y="${this._layout.PHOTO.top + this._layout.CAR_FRAME.at[1]}" width="${this._layout.CAR_FRAME.size[0]}" height="${this._layout.CAR_FRAME.size[1]}" preserveAspectRatio="none" transform="translate(0 ${this._layout.PHOTO.top}) matrix(${this._layout.DOUBLE_GARAGE.car.join(" ")}) translate(0 ${-this._layout.PHOTO.top})"/>
          <image id="chargerArt" display="none" href="${this._layout.ARTWORK["charger_day.png"].href}" x="${this._layout.ARTWORK["charger_day.png"].at[0]}" y="${this._layout.PHOTO.top + this._layout.ARTWORK["charger_day.png"].at[1]}" width="${this._layout.ARTWORK["charger_day.png"].size[0]}" height="${this._layout.ARTWORK["charger_day.png"].size[1]}" preserveAspectRatio="none"/>
          <image id="chargerArt2" display="none" href="${this._layout.ARTWORK["charger_day.png"].href}" x="${this._layout.ARTWORK["charger_day.png"].at[0]}" y="${this._layout.PHOTO.top + this._layout.ARTWORK["charger_day.png"].at[1]}" width="${this._layout.ARTWORK["charger_day.png"].size[0]}" height="${this._layout.ARTWORK["charger_day.png"].size[1]}" preserveAspectRatio="none" transform="translate(0 ${this._layout.PHOTO.top}) matrix(${this._layout.DOUBLE_GARAGE.car.join(" ")}) translate(0 ${-this._layout.PHOTO.top})"/>
          <rect x="0" y="${-this._layout.PHOTO.bleed}" width="${this._layout.PHOTO.width}" height="${this._layout.PHOTO.bleed + this._layout.FADE.topEnd}" class="fadeRect" fill="url(#fadeTop)"/>
          <rect x="0" y="${this._layout.FADE.bottomStart}" width="${this._layout.PHOTO.width}" height="${this._layout.SCENE.height - this._layout.FADE.bottomStart + this._layout.PHOTO.bleed}" class="fadeRect" fill="url(#fadeBottom)"/>
          <rect x="0" y="${-this._layout.PHOTO.bleed}" width="520" height="${this._layout.SCENE.height + 2 * this._layout.PHOTO.bleed}" fill="url(#fadeLeft)"/>
          ${this._layout.LEADERS.map((d, i) => battery || i !== 2 ? `<path class="leader${i >= 2 ? " lowerLeader" : ""}" data-d="${d}" d="${d}"/>` : "").join("")}
          ${flows}
          <image id="localInverterArt" href="${this._layout.EQUIPMENT.inverter.href}" x="${this._layout.EQUIPMENT.inverter.x}" y="${this._layout.EQUIPMENT.inverter.y}" width="${this._layout.EQUIPMENT.inverter.width}" height="${this._layout.EQUIPMENT.inverter.height}"/>
          ${battery ? `<image id="localBatteryArt" href="${this._layout.EQUIPMENT.battery.href}" x="${this._layout.EQUIPMENT.battery.x}" y="${this._layout.EQUIPMENT.battery.y}" width="${this._layout.EQUIPMENT.battery.width}" height="${this._layout.EQUIPMENT.battery.height}"/>` : ""}
        </svg>
        <div class="node weather" id="weather" hidden><button id="weatherButton" title="Show the weather forecast"><span id="weatherIcon"></span><strong id="weatherTemp"></strong></button></div>
        <div class="node lead" style="${this._placeAt(this._layout.READINGS.pv)}"><button id="pvButton" title="Show PV string details"><strong id="pv">—</strong><small>SOLAR ›</small></button></div>
        <div class="node lead" style="${this._placeAt(this._layout.READINGS.home)}"><button id="homeButton" title="Show home power usage" disabled><strong id="home">—</strong><small>HOME<span id="homeMore" hidden> ›</span></small></button></div>
        <div class="lower" style="${lowerStyle}">
          ${battery ? '<div class="node"><strong id="battery">—</strong><small>SigenStor · <button id="socButton" title="Show battery level history"><span id="soc">—</span></button></small><em id="battStatus"></em></div>' : ""}
          <div class="node"${battery ? "" : ' style="grid-column:2"'}><button id="gridButton" title="Show grid details"><strong id="grid">—</strong><small>GRID <span class="nobreak"><span id="gridLabel"></span><span id="gridMore"> ›</span></span></small></button><em id="gridStatus"></em><em id="phaseMode"></em></div>
        </div>
        <div class="sidecol" id="chargers">
          <div class="node" id="acNode"><strong id="ac">—</strong><small>AC CHARGER</small><em id="acSoc"></em><em id="acTotal"></em></div>
          <div class="node" id="dcNode"><button id="dcButton" title="Adjust DC charging power limit"><strong id="dc">—</strong><small>DC CHARGER<span id="dcGear"> ⚙</span></small><em id="dcSoc"></em><em id="dcLifetime" class="lifetime stack"></em></button></div>
        </div>
      </div></section>`;
    const batteryLevel = `<button class="link" id="socLevel"><strong id="socLarge">—</strong><div class="socbar"><div class="socfill" id="socFill"></div></div></button><button class="link muted" id="capacity" title="Show stored energy today"><span id="capacityText"></span></button>`;
    const tiles = `<div class="stats"${battery ? "" : ' style="grid-template-rows:repeat(2,minmax(10px,1fr) auto auto auto minmax(10px,1fr) 9px)"'}>
          ${DAILY_TILES.filter(([, key]) => battery || !BATTERY_KEYS.has(key)).map(([id, , label], i) => `<button class="stat" style="grid-row-start:${6 * Math.floor((i && i + 1) / 2) + 1}"><small>${label}<span class="gap" id="${id}Gap" title="Missing data" hidden>⚠</span></small><b id="${id}">—</b></button>` + (id === "dayPv" ? '<button class="stat" id="forecastStat" style="grid-row-start:1" hidden><small>Solar forecast</small><b id="dayForecast">—</b><small id="forecastPerf"></small></button>' : "")).join("")}
        </div>`;
    const metrics = `<div class="legend" id="legendPower">${legend}</div><div class="legend" id="legendBars" hidden></div>
      <div class="chart-wrap"><svg id="chart"></svg><div class="tip" id="chartTip" hidden></div><div class="busy" id="chartBusy" hidden></div></div><div class="sun-times" id="sunTimes"><span id="sunrise">Sunrise —</span><span id="sunset">Sunset —</span></div>`;
    const sankey = `<div class="chart-wrap"><svg id="statChart" role="group" aria-label="Energy flows, estimated"></svg><div class="busy" id="statBusy" hidden></div></div><div class="statsum" id="statSummary" hidden></div><div class="statcards" id="statCards"></div><pre class="muted" id="statDebug" hidden></pre><div class="statdata" id="statData" hidden><button id="statCopy">Copy the recorded data</button><a id="statDownload" download="sigenergy-statistics.json">Download (JSON)</a><span class="muted" id="statCopied"></span></div>`;
    const dialogs = {
      pvDialog: `
    <dialog id="pvDialog" aria-labelledby="pvTitle"><div class="dlg">
      ${head("pv", "PV Strings")}
      <section class="panel"><h3>PV real time info</h3><div class="pv-wrap"><table class="pv-table">
        <thead><tr><th></th><th>Voltage<br>(V)</th><th>Current<br>(A)</th><th>Power<br>(kW)</th><th>Today<br>(kWh)</th><th>Lifetime<br>(kWh)</th></tr></thead>
        <tbody>${this._pv.map(({ name }, i) => `<tr id="pvRow${i}"><th scope="row"><i class="dot" style="background:${PV_COLORS[i % PV_COLORS.length]}"></i></th>${["voltage", "current", "power", "daily_energy", "accumulated_energy"].map((k) => `<td id="pv${i}_${k}">—</td>`).join("")}</tr>`).join("")}</tbody>
        <tfoot><tr id="pvThirdRow" hidden><th scope="row"><i class="dot" style="background:var(--pv-third)"></i>Third-party PV</th><td></td><td></td><td id="pvThird_power">—</td><td id="pvThird_daily_energy">—</td><td id="pvThird_accumulated_energy">—</td></tr><tr><th scope="row">Total</th><td></td><td></td><td id="pvTotal_power">—</td><td id="pvTotal_daily_energy">—</td><td id="pvTotal_accumulated_energy">—</td></tr></tfoot>
      </table></div><div class="muted" id="pvLifetimeNote" hidden>String lifetimes are counted by the integration and may miss past production. Total is the inverter's own counter.</div></section>
      <section class="panel"><div class="charthead"><h3>PV power (kW) · Today</h3><span class="muted" id="pvChartStatus"></span></div>
      <div class="legend">${this._pv.map(({ name }, i) => `<span id="pvLegend${i}"><i class="dot" style="background:${PV_COLORS[i % PV_COLORS.length]}"></i></span>`).join("")}<span id="pvLegendThird" hidden><i class="dot" style="background:var(--pv-third)"></i>Third-party PV</span></div>
      <div class="chart-wrap"><svg id="pvChart"></svg><div class="tip" id="pvChartTip" hidden></div></div></section>
    </div></dialog>`,
      gridDialog: `
    <dialog id="gridDialog" aria-labelledby="gridTitle"><div class="dlg">
      ${head("grid", "Grid")}
      <section class="panel"><h3>Grid real time info</h3><div class="pv-wrap"><table class="pv-table">
        <thead><tr><th></th>${GRID_KINDS.map((kind) => `<th data-column="${kind}">${{ voltage: "Voltage", current: "Current", power: "Power", active_power: "Grid" }[kind]}<br>(${GRID_UNITS[kind]})</th>`).join("")}</tr></thead>
        <tbody>${GRID_PHASES.map((phase) => `<tr id="gridRow_${phase}"><th scope="row">Phase ${phase.toUpperCase()}</th>${GRID_KINDS.map((kind) => `<td class="pick" data-column="${kind}"><button id="grid_${phase}_${kind}" data-phase="${phase}" data-kind="${kind}">—</button></td>`).join("")}</tr>`).join("")}</tbody>
      </table></div><div class="muted" id="gridNote">Grid: the grid sensor's active power, positive while importing.</div><button class="gridpf" id="gridPf" data-kind="power_factor">Power factor <span id="gridPfValue">—</span></button></section>
      <section class="panel"><div class="charthead"><h3 id="gridChartTitle"></h3><span class="muted" id="gridChartStatus"></span></div>
      <div class="chart-wrap"><svg id="gridChart"></svg><div class="tip" id="gridChartTip" hidden></div></div></section>
    </div></dialog>`,
      energyDialog: `
    <dialog id="energyDialog" aria-labelledby="energyTitle"><div class="dlg">
      ${head("energy", "Battery energy")}
      <section class="panel"><div class="home-total"><span>Stored now</span><b id="energyNow">—</b></div><div class="muted" id="energyOf"></div></section>
      <section class="panel"><div class="charthead"><h3>Stored energy (kWh) · Today</h3><span class="muted" id="energyChartStatus"></span></div>
      <div class="chart-wrap"><svg id="energyChart"></svg><div class="tip" id="energyChartTip" hidden></div></div></section>
    </div></dialog>`,
      socDialog: `
    <dialog id="socDialog" aria-labelledby="socTitle"><div class="dlg">
      ${head("soc", "Battery level")}
      <section class="panel"><div class="home-total"><span>State of charge</span><b id="socNow">—</b></div></section>
      <section class="panel"><div class="charthead"><h3>State of charge (%) · Today</h3><span class="muted" id="socChartStatus"></span></div>
      <div class="chart-wrap"><svg id="socChart"></svg><div class="tip" id="socChartTip" hidden></div></div></section>
    </div></dialog>`,
      homeDialog: `
    <dialog id="homeDialog" aria-labelledby="homeTitle"><div class="dlg">
      ${head("home", "Home power usage")}
      <section class="panel"><div class="home-total"><span>Home consumption</span><b id="homeTotal">—</b></div><div class="muted" id="homeMeasured"></div><div class="homewarn" id="homeWarn" hidden>⚠ The listed loads exceed the home consumption: some may be counted twice. In the Energy dashboard, set the Upstream device of a device measured by another.</div></section>
      <section class="panel"><div class="loads" id="homeLoads"></div></section>
    </div></dialog>`,
      forecastDialog: `
    <dialog id="forecastDialog" aria-labelledby="forecastTitle"><div class="dlg">
      ${head("forecast", "Solar performance")}
      <section class="panel"><div class="home-total"><span>Performance today</span><b id="forecastPerfNow">—</b></div><div class="muted" id="forecastSummary"></div><button class="link muted" id="forecastEntity" hidden>Forecast details ›</button></section>
      <section class="panel"><div class="charthead"><h3>Solar produced and forecast (kWh) · Today</h3><span class="muted" id="forecastChartStatus"></span></div>
      <div class="legend"><span><i class="dot" style="background:var(--c-solar)"></i>Produced</span><span><i class="dot" style="background:var(--sub)"></i>Forecast</span></div>
      <div class="chart-wrap"><svg id="forecastChart"></svg><div class="tip" id="forecastChartTip" hidden></div></div></section>
    </div></dialog>`
    };
    const more = this._tapAction() ? '<span class="more"> ›</span>' : "";
    const header = (heading, sub = "", bar = picker) => `<div class="header"><div class="title"><div class="heading">${heading}</div>${sub}</div>${bar}</div>`;
    const body = !solo ? `<div class="header"><div class="title"><div class="heading"><span id="heading"></span>${more}</div><div class="sub">Live power flow</div></div>${picker}<div class="sub" id="stamp"></div></div>
      <div class="frame"><div class="layout">${scene}<aside class="sidebar fill">${battery ? `<section class="panel"><h3>Battery level</h3>${batteryLevel}</section>` : ""}
        <section class="panel daypanel"><h3>Energy statistics</h3>${tiles}</section>
      </aside></div></div>
      <section class="panel chartpanel"><div class="charthead"><h3 id="chartTitle">Power metrics · Today</h3><span class="muted" id="chartStatus">Loading history…</span></div>
      ${metrics}</section>
      <section class="panel statpanel" id="statPanel"${this.config.show_energy_statistics ? "" : " hidden"}><div class="charthead"><h3>Energy statistics<button class="gap" id="statGap" title="Missing data" hidden>⚠</button></h3><span class="muted" id="statStatus">Loading…</span></div>
      ${sankey}</section>` : {
      scene: () => header(`<span id="heading"></span>${more}`, '<div class="sub">Live power flow</div>', '<div class="sub" id="stamp"></div>') + scene,
      battery: () => header(`<span id="heading"></span>${more}`, "", "") + (battery ? batteryLevel : ""),
      tiles: () => header(`<span id="heading"></span>${more}`) + tiles,
      metrics: () => header(`<span id="heading"></span><span id="chartTitle"${this.config.title ? " hidden" : ""}>Power metrics · Today</span>${more}`, '<div class="sub" id="chartStatus">Loading history…</div>') + metrics,
      sankey: () => header(`<span id="heading"></span>${more}<button class="gap" id="statGap" title="Missing data" hidden>⚠</button>`, '<div class="sub" id="statStatus">Loading…</div>') + sankey
    }[part]();
    const dialogIds = !solo ? Object.keys(dialogs) : { scene: ["pvDialog", "gridDialog", "socDialog", "homeDialog"], battery: ["energyDialog"], tiles: ["forecastDialog"] }[part] ?? [];
    this.shadowRoot.innerHTML = `<style>
      :host{display:block;color:var(--fg);font-family:Roboto,Arial,sans-serif;${styleVars("night")}}
      :host([light]){${styleVars("day")}}
      [hidden]{display:none !important}
      button *{pointer-events:none}
      ha-card.tappable{cursor:pointer}
      ha-card{container-type:inline-size;display:block;background:var(--card);border:1px solid var(--card-line);border-radius:16px;overflow:hidden;color:inherit;padding:16px;box-sizing:border-box}
      .header{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'title bar' 'title stamp';align-items:center;gap:4px 12px;margin-bottom:14px}.header>.title{grid-area:title}.header>#stamp{grid-area:stamp;justify-self:end}
      .heading{font-size:20px;font-weight:650;letter-spacing:.2px}.sub{font-size:12px;color:var(--sub)}
      .layout{display:grid;grid-template-columns:minmax(0,2.4fr) minmax(240px,.75fr);gap:14px}
      .scene{position:relative;overflow:hidden;border-radius:12px;background:var(--scene);height:${this._layout.SCENE.height}px}
      .plane{position:absolute;top:0;left:0;width:${this._layout.SCENE.width}px;height:${this._layout.SCENE.height}px;--s:1}
      .plane>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
      /* The supplied house has its own garage; never overlay the original garage artwork. */
      #garageArt,#doubleArt{display:none!important}
      .fade{stop-color:var(--fade)}.fadeRect{opacity:var(--fade-opacity)}
      .leader{fill:none;stroke:var(--leader);stroke-width:1;vector-effect:non-scaling-stroke}
      .wire{fill:none;stroke:rgba(18,26,30,.4);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;transition:stroke .4s}
      .flow.active .wire{stroke:var(--wire-on)}
      #carChargeFlow:not(.active){display:none}
      .glow,.comet{fill:none;stroke:var(--comet);stroke-linecap:round;stroke-linejoin:round;display:none}
      .glow{stroke-width:9;opacity:.6}.comet{stroke-width:3.4;opacity:.3}
      .flow.active.moving .glow,.flow.active.moving .comet{display:inline}
      .node{position:absolute;z-index:2;color:var(--node-fg);white-space:nowrap;line-height:1.2;text-shadow:var(--node-shadow)}
      .node strong{display:block;font-size:clamp(14px,calc(27px * var(--s)),30px);font-weight:580}
      .node small,.node em{font-weight:500}
      .node small{display:block;font-size:clamp(11px,calc(19px * var(--s)),20px);color:var(--node-sub);margin-top:.15em;letter-spacing:.3px}
      .node em{display:block;font-size:clamp(10px,calc(13px * var(--s)),14px);font-style:normal;color:var(--node-em);margin-top:.2em}
      .node em:empty{display:none}
      .node em.stack span{display:block}.node em.stack span+span::before{content:none}
      .compact .node em.lifetime:not(.stack) span{display:inline}.compact .node em.lifetime:not(.stack) span+span::before{content:' · '}
      .node em span+span::before{content:' · '}
      .narrow .lead{transform:translateX(calc(-100% - 24px * var(--s)));text-align:right}
      .compact .sidecol .node{max-width:calc(430px * var(--s))}.narrow .sidecol .node{max-width:calc(230px * var(--s))}.compact .sidecol em{white-space:normal}
      .compact .lower .node+.node{max-width:calc(240px * var(--s))}.narrow .lower .node+.node{max-width:calc(150px * var(--s))}.compact .lower em{white-space:normal}
      .compact .node em span{display:block}.compact .node em span+span::before{content:none}
      .node.weather button{display:flex;align-items:center;gap:calc(10px * var(--s))}.weather svg{width:clamp(30px,calc(58px * var(--s)),62px);height:clamp(30px,calc(58px * var(--s)),62px);overflow:visible}
      .sidecol{position:absolute;top:50%;transform:translateY(-50%);z-index:2;display:flex;flex-direction:column;justify-content:space-between;gap:max(14px,calc(24px * var(--s)));min-height:calc(184px * var(--s))}
      .double #chargers{flex-direction:row;top:auto;bottom:${((this._layout.SCENE.height - this._layout.READINGS.lower.bottom) / this._layout.SCENE.height * 100).toFixed(3)}%;transform:none;min-height:0;gap:max(14px,calc(40px * var(--s)))}
      .lower{position:absolute;z-index:2;display:block}.lower .node{position:absolute;pointer-events:auto}.lower>.node:first-child{min-width:0;padding-right:calc(12px * var(--s))}.lower>.node:first-child em{white-space:normal}
      .lower>.node:first-child{${this._placeAt(this._layout.READINGS.battery)}}
      .lower>.node+.node{${this._placeAt(this._layout.READINGS.grid)}}
      .narrow .lower>.node+.node{top:auto;bottom:8px}
      .sidecol .node{position:static;border-left:1px solid var(--leader);padding-left:max(6px,calc(10px * var(--s)))}
      .node button{all:unset;cursor:pointer;display:block}.node button[disabled]{cursor:default}.nobreak{white-space:nowrap}.narrow #gridButton small{white-space:normal}.node small button{display:inline}.node button:focus-visible{outline:2px solid #71d3d1}
      .sidebar{display:flex;flex-direction:column;gap:12px}.panel{background:var(--panel);border:1px solid var(--panel-line);border-radius:12px;padding:13px}
      .panel h3{margin:0 0 11px;font-size:14px;font-weight:600;color:var(--heading)}
      /* Each row of tiles is five tracks: space, label, value, notes, space, then the gap to the next row. The tiles share
         them (subgrid), so labels and values line up across a row however they wrap. */
      .stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:9px;grid-template-rows:repeat(3,minmax(10px,1fr) auto auto auto minmax(10px,1fr) 9px);margin-bottom:-9px}
      .sidebar.fill>.daypanel{flex:1;display:flex;flex-direction:column}.sidebar.fill .stats{flex:1}.stat.wide{grid-column:1/-1}
      .stat{all:unset;box-sizing:border-box;background:var(--tile);border-radius:8px;padding:10px;cursor:pointer;transition:background .2s}.stat:hover{background:var(--tile-hover)}.stat[disabled]{cursor:default}.stat[disabled]:hover{background:var(--tile)}.stat:focus-visible{outline:2px solid #71d3d1}.stat small{font-size:11px;color:var(--tile-sub);display:block}.stat b{font-size:18px;display:block;margin-top:4px}#forecastPerf{margin-top:4px}#forecastPerf span{display:block}
      .stat{grid-row-end:span 5;display:grid;grid-template-rows:minmax(10px,1fr) auto auto auto minmax(10px,1fr);grid-template-rows:subgrid;padding-block:0}
      .stat>small:first-child{grid-row:2}.stat>b{grid-row:3}#forecastPerf{grid-row:4}
      .link{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;border-radius:6px}.link:hover{filter:brightness(1.2)}.link:focus-visible{outline:2px solid #71d3d1}
      .socbar{height:10px;background:var(--bar);border-radius:8px;overflow:hidden;margin:9px 0}.socfill{height:100%;background:var(--bar-fill);width:0%;transition:width .5s}
      .statpanel{margin-top:14px}.statbar{grid-area:bar;display:flex;gap:10px;align-items:center;justify-content:flex-end}
      .statnav{display:flex;align-items:center;gap:4px;min-width:0;background:var(--tile);border-radius:10px;padding:3px}.statnav>span{flex:0 1 auto;min-width:170px;text-align:center;font-size:14px;font-variant-numeric:tabular-nums}.statnav>span>span{white-space:nowrap}
      .statnav button{all:unset;cursor:pointer;width:34px;height:30px;text-align:center;font-size:20px;line-height:30px;border-radius:8px;color:var(--icon)}.statnav button:hover{background:var(--tile-hover)}.statnav button[disabled]{opacity:.3;cursor:default}.statnav button:focus-visible,.statrange:focus-visible{outline:2px solid #71d3d1}
      .statbar.fixed .statnav{background:none;padding:0}.statbar.fixed .statnav>span{min-width:0;color:var(--sub)}
      .statrange{appearance:none;-webkit-appearance:none;background:var(--tile);color:var(--fg);border:1px solid var(--panel-line);border-radius:10px;padding:7px 28px 7px 12px;font:inherit;font-size:14px;cursor:pointer}
      #statChart{width:100%;display:block}.skn{cursor:pointer;transition:opacity .2s}.skn:focus-visible{outline:none}.skn:focus-visible rect.skbox{stroke:#71d3d1;stroke-width:2}.skr{opacity:.5;transition:opacity .2s}.skr.on{opacity:.8}.skr.dim{opacity:.1}.skn.dim{opacity:.3}
      .sktext{font-family:inherit;fill:#142024;pointer-events:none}.skpct{font-family:inherit;font-size:11px;fill:var(--fg);pointer-events:none;paint-order:stroke;stroke:var(--panel);stroke-width:3px}
      .statsum{text-align:center;margin:12px 0 8px;padding:10px;border:1px solid var(--panel-line);border-radius:12px}.statsum b{font-size:24px}.statsum small{font-size:13px;color:var(--sub);margin-left:4px}.statsum div{color:var(--sub);font-size:14px;margin-top:2px}
      .statdata{display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-top:8px;font-size:13px}.statdata button{all:unset;cursor:pointer;color:var(--c-battery)}.statdata a{color:var(--c-battery);cursor:pointer}
      .statpanel pre{user-select:text;-webkit-user-select:text;white-space:pre-wrap;font-family:inherit;font-size:12px;margin:10px 0 0}
      .statcards{display:flex;flex-wrap:wrap;gap:9px}.statcard{flex:1 1 140px;box-sizing:border-box;background:var(--tile);border-radius:10px;padding:10px 12px}.statcard b{font-size:18px;display:block}.statcard span{font-size:13px;color:var(--tile-sub);display:block}
      .chartpanel{margin-top:14px}.charthead{display:flex;justify-content:space-between;align-items:center}.legend{font-size:11px;color:var(--legend)}
      .legend span{margin-right:12px}.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}.dash{display:inline-block;width:14px;border-top:2px dashed var(--legend);vertical-align:middle;margin-right:4px}
      .sun-times{display:flex;justify-content:space-between;gap:12px;margin-top:10px;padding:10px 15px;border-radius:24px;background:var(--pill);color:var(--pill-fg);font-size:12px}
      #chart,#pvChart{width:100%;height:170px;display:block;touch-action:pan-y}.muted{color:var(--muted);font-size:12px}
      .chart-wrap{position:relative}.gap{all:unset;cursor:pointer;color:#e0a030;margin-left:4px}.gap[hidden]{display:none}.note{position:fixed;z-index:20;max-width:270px;background:var(--tip);color:inherit;border:1px solid var(--tip-line);border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.45;box-shadow:0 6px 18px var(--tip-shadow)}.note[hidden]{display:none}.tip .gaptip{color:#d08a16;white-space:normal;max-width:250px}.busy{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}.busy[hidden]{display:none}.busy::after{content:'';width:22px;height:22px;border:2.5px solid var(--grid);border-top-color:var(--axis);border-radius:50%;animation:busy .8s linear infinite}@keyframes busy{to{transform:rotate(360deg)}}
      .tip{position:absolute;top:4px;z-index:3;pointer-events:none;background:var(--tip);border:1px solid var(--tip-line);border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.5;white-space:nowrap;box-shadow:0 6px 18px var(--tip-shadow);font-variant-numeric:tabular-nums}
      .tip b{display:block;font-size:12px;color:var(--heading);margin-bottom:2px}
      .tip div{display:flex;align-items:center;gap:6px}.tip span{margin-left:auto;padding-left:14px;color:var(--fg)}.tip em{font-style:normal;color:var(--muted)}
      dialog{background:var(--dialog);color:var(--fg);border:1px solid var(--dialog-line);border-radius:16px;padding:0;width:min(760px,calc(100vw - 24px));max-height:calc(100vh - 32px);box-sizing:border-box;font-family:Roboto,Arial,sans-serif}
      dialog::backdrop{background:rgba(0,0,0,.6)}
      .dlg{padding:16px;display:flex;flex-direction:column;gap:14px}
      .dlg-head{display:flex;justify-content:space-between;align-items:center}.dlg-head h2{margin:0;font-size:18px;font-weight:600}
      .dlg-head button{all:unset;cursor:pointer;font-size:20px;line-height:1;padding:4px 8px;border-radius:8px;color:var(--icon)}.dlg-head button:focus-visible{outline:2px solid #71d3d1}
      .pv-wrap{overflow-x:auto}
      .pv-table{width:100%;border-collapse:separate;border-spacing:6px;font-size:14px;font-variant-numeric:tabular-nums}
      .pv-table th{font-size:12px;font-weight:500;color:var(--sub);text-align:center;padding:0 4px}
      .pv-table td{background:var(--tile);border-radius:8px;padding:9px 8px;text-align:center;white-space:nowrap}
      .pv-table th[scope=row]{text-align:left;font-size:13px;color:var(--fg);white-space:nowrap}
      .pv-table tfoot td{background:transparent;color:var(--heading);font-weight:600}
      .pv-table .dot{margin-right:6px}
      .pv-table td.pick{padding:0}.pick button{all:unset;box-sizing:border-box;display:block;width:100%;padding:9px 8px;border-radius:8px;cursor:pointer}.pick button[disabled]{cursor:default}
      .pick button[aria-pressed=true],.gridpf[aria-pressed=true]{outline:2px solid var(--c-grid);outline-offset:-2px}.pick button:focus-visible,.gridpf:focus-visible{outline:2px solid #71d3d1}
      #gridNote,#pvLifetimeNote{margin:4px 14px 0}.gridpf{all:unset;cursor:pointer;display:inline-block;margin:6px 6px 0;padding:4px 8px;border-radius:8px;font-size:14px;font-variant-numeric:tabular-nums}
      .loads{display:flex;flex-direction:column;gap:6px}
      .load{all:unset;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) auto 3.5em;gap:2px 12px;align-items:center;background:var(--tile);border-radius:8px;padding:9px 12px;cursor:pointer;font-size:14px;font-variant-numeric:tabular-nums}
      .load:focus-visible{outline:2px solid #71d3d1}
      .load .name{display:flex;align-items:center;gap:8px;min-width:0}.load .name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .load ha-icon{--mdc-icon-size:18px;color:var(--icon);flex:none}
      .load .pct{color:var(--muted);font-size:12px;text-align:right}
      .load .bar{grid-column:1/-1;height:4px;border-radius:2px;background:var(--load-bar);overflow:hidden}.load .bar i{display:block;height:100%;background:var(--load-fill)}
      .homewarn{color:#d08a16;font-size:12px;margin-top:6px}.homewarn[hidden]{display:none}
      .load.other{cursor:default;background:transparent;border:1px dashed var(--other-line)}.load.other .bar i{background:var(--other-fill)}
      .home-total{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--icon)}.home-total b{font-size:22px;color:var(--fg)}
      .frame{container-type:inline-size}
      @container (max-width:800px){.layout{grid-template-columns:1fr}}
      @container (max-width:680px){.header{grid-template-areas:'title stamp' 'bar bar'}.statbar{justify-content:space-between;margin-top:8px}}
      @container (max-width:420px){.statnav>span{min-width:0}}
    </style>
    <ha-card${more && ' class="tappable"'}>${body}
    </ha-card><div class="note" id="gapNote" role="status" hidden></div>${dialogIds.map((id) => dialogs[id]).join("")}`;
    this.root = this.shadowRoot;
    this._id("heading").textContent = [this.config.title, this.config.name].filter(Boolean).join(" · ");
    if (this._id("pvDialog")) this._pv.forEach(({ name }, i) => {
      this._id(`pvRow${i}`).querySelector("th").append(String(name));
      this._id(`pvLegend${i}`).append(String(name));
    });
    this._sceneFile = null;
    this._failed ??= /* @__PURE__ */ new Set();
    for (const photo of this.root.querySelectorAll(".photo"))
      photo.addEventListener("error", () => {
        const current = photo.getAttribute("href");
        const cloudy = this._houseImage("cloudy", this._isDay());
        const fallback = current === cloudy ? TRANSPARENT_IMAGE : cloudy;
        if (current !== TRANSPARENT_IMAGE) photo.setAttribute("href", fallback);
      });
    for (const id of ["carArt", "carArt2", "doubleArt"])
      this._id(id)?.addEventListener("error", (event) => {
        const href = event.target.getAttribute("href");
        if (!href || this._failed.has(href)) return;
        console.warn(`sigenergy-flow-card: image not found: ${href}`);
        this._failed.add(href);
        this._showCars();
      });
    this._loaded ??= /* @__PURE__ */ new Set();
    this._id("doubleArt")?.addEventListener("load", (event) => {
      this._loaded.add(event.target.getAttribute("href"));
      this._showCars();
    });
    this._loadRows = /* @__PURE__ */ new Map();
    this._loadsEmpty = null;
    this._flowItems = !this._shown.has("scene") ? [] : Object.keys(this._layout.FLOWS).map((id) => {
      const group = this._id(id);
      return { id, group, wire: group.querySelector(".wire"), length: 0, glow: group.querySelector(".glow"), comets: [...group.querySelectorAll(".comet")] };
    });
    for (const item of this._flowItems)
      item.parent = this._flowItems.find((other) => other.id === BRANCHES[item.id]);
    for (const [button, id, show] of [
      ["pvButton", "pvDialog", () => {
        this._updatePv();
        this._loadPvHistory();
      }],
      ["gridButton", "gridDialog", () => {
        this._updateGrid();
        this._loadGridHistory();
      }],
      ["homeButton", "homeDialog", () => this._updateHome()],
      ["capacity", "energyDialog", () => {
        this._updateEnergy();
        this._loadEnergyHistory();
      }],
      ["socButton", "socDialog", () => {
        this._updateSoc();
        this._loadSocHistory();
      }],
      ["forecastStat", "forecastDialog", () => {
        this._updateForecastDialog();
        this._loadForecastChart();
      }]
    ]) if (this._id(id)) this._id(button)?.addEventListener("click", () => {
      this._id(id).showModal();
      show();
    });
    for (const d of this.root.querySelectorAll("dialog")) {
      d.querySelector(".dlg-head button").addEventListener("click", () => d.close());
      d.addEventListener("click", (e) => {
        if (e.target === d) d.close();
      });
    }
    this._id("homeLoads")?.addEventListener("click", (e) => {
      const entityId = e.target.closest("[data-entity]")?.dataset.entity;
      if (!entityId) return;
      this._id("homeDialog").close();
      this._moreInfo(entityId);
    });
    this._id("forecastEntity")?.addEventListener("click", () => {
      this._id("forecastDialog").close();
      this._moreInfo(this._ent("solar_forecast_today"));
    });
    this._gridPick ??= { phase: "a", kind: "voltage" };
    this._id("gridDialog")?.addEventListener("click", (e) => {
      const pick = e.target.closest("[data-kind]");
      if (!pick || pick.disabled) return;
      this._gridPick = { phase: pick.dataset.phase ?? null, kind: pick.dataset.kind };
      this._updateGrid();
      this._loadGridHistory();
    });
    for (const stat of this.root.querySelectorAll(".stat:not(#forecastStat), #socLevel"))
      stat.addEventListener("click", (e) => {
        const gap = e.target.closest(".gap");
        if (gap) {
          e.stopPropagation();
          this._showNote(gap);
        } else this._moreInfo(stat.dataset.entity);
      });
    this._id("statGap")?.addEventListener("click", (e) => this._showNote(e.currentTarget));
    for (const gap of this.root.querySelectorAll(".gap")) {
      gap.addEventListener("pointerenter", () => this._showNote(gap));
      gap.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "mouse") this._id("gapNote").hidden = true;
      });
    }
    this.root.addEventListener("pointerdown", (e) => {
      if (!e.target.closest?.(".gap")) this._id("gapNote").hidden = true;
    });
    const tap = this._tapAction(), skip = `button, select, a, #chart, [data-side]${this._solo ? "" : ", .sidebar, .chartpanel, .statpanel"}`;
    if (tap) this.root.querySelector("ha-card").addEventListener("click", (e) => {
      if (e.composedPath().some((el) => el.matches?.(skip))) return;
      this.dispatchEvent(new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config: { entity: tap.entity, tap_action: tap }, action: "tap" } }));
    });
    this._observeCharts();
    for (const [chart, tip] of [["chart", "chartTip"], ["pvChart", "pvChartTip"], ["gridChart", "gridChartTip"], ["energyChart", "energyChartTip"], ["socChart", "socChartTip"], ["forecastChart", "forecastChartTip"]]) {
      const svg = this._id(chart), box = this._id(tip);
      if (!svg) continue;
      const show = (e) => this._hoverChart(svg, box, e);
      svg.addEventListener("pointermove", show);
      svg.addEventListener("pointerdown", show);
      svg.addEventListener("pointerleave", () => this._hideHover(svg, box));
    }
    this._id("dcButton")?.addEventListener("click", () => this._moreInfo(this._ent("dc_charger_limit")));
    this._id("weatherButton")?.addEventListener("click", () => this._moreInfo(this._ent("weather")));
    this._weatherKey = null;
    this._wireStatistics();
    if (this._flowStates) for (const id of Object.keys(this._flowStates)) this._applyFlowClass(id);
  }
  _observeCharts() {
    if (this._chartObserver) this._chartObserver.disconnect();
    this._chartObserver = new ResizeObserver((entries) => {
      for (const entry of entries) (entry.target._redraw ?? entry.target.fit)?.();
    });
    for (const id of ["chart", "pvChart", "gridChart", "energyChart", "socChart", "forecastChart", "statChart"]) if (this._id(id)) this._chartObserver.observe(this._id(id));
    const scene = this._id("scene"), sidebar = this.root.querySelector(".sidebar");
    if (!scene) return;
    scene.fit = () => this._fitScene();
    if (sidebar) sidebar.fit = scene.fit;
    this._chartObserver.observe(scene);
    for (const el of [this.root.querySelector(".lower"), this._id("chargers")]) {
      el.fit = scene.fit;
      this._chartObserver.observe(el);
    }
    if (sidebar) this._chartObserver.observe(sidebar);
  }
  // The lifetime parts (charged, discharged) share a line when it fits beside the garage, else stack;
  // with a single charger the line must also stop short of the charger on the garage wall.
  _stackLifetime(narrow, scale) {
    const art = this._layout.ARTWORK["charger_day.png"], single = this._id("acNode").hidden !== this._id("dcNode").hidden;
    const double = this._id("plane").classList.contains("double");
    const room = narrow ? 230 : double ? (this._layout.READINGS.lower.left - this._layout.READINGS.chargers[0]) / 2 - 40 : single ? art.at[0] - this._layout.READINGS.chargers[0] - 8 : 420;
    const el = this._id("dcLifetime");
    el.classList.remove("stack");
    el.style.whiteSpace = "nowrap";
    const range = document.createRange();
    range.selectNodeContents(el);
    const width = range.getBoundingClientRect().width;
    el.style.whiteSpace = "";
    el.classList.toggle("stack", width > room * scale);
  }
  // With one charger its readings are level with the charger on the garage wall; otherwise they are
  // centred vertically.
  // With the double garage, they stand side by side on the driveway instead, each under its car (AC left, DC right),
  // in line with SigenStor and GRID.
  _alignChargers(narrow) {
    const chargers = this._id("chargers"), ac = this._id("acNode"), dc = this._id("dcNode");
    Object.assign(chargers.style, { left: `${1256 / this._layout.SCENE.width * 100}%`, top: `${710 / this._layout.SCENE.height * 100}%`, transform: "translateY(-50%)", minHeight: "0" });
  }
  // The scene is shown at its preferred scale with the sides cropped; once the visible width reaches
  // the protected range, the whole scene scales down instead, so the house always stays in view.
  // Beside a taller sidebar, it scales up to fill the row as far as the protected range allows.
  _fitScene() {
    const scene = this._id("scene"), plane = this._id("plane"), sidebar = this.root.querySelector(".sidebar");
    const width = scene.clientWidth;
    if (!width) return;
    const narrow = width < this._layout.SCENE.narrowBelow && matchMedia("(orientation: portrait)").matches;
    const [keepLeft, keepRight] = narrow ? this._layout.SCENE.keepNarrow : this._layout.SCENE.keep, keepWidth = keepRight - keepLeft;
    let scale = width / Math.min(this._layout.SCENE.width, Math.max(keepWidth, width / this._layout.SCENE.scale));
    let height = this._layout.SCENE.height * scale;
    if (sidebar && sidebar.offsetTop === scene.offsetTop && sidebar.lastElementChild) {
      sidebar.classList.remove("fill");
      const sidebarHeight = sidebar.lastElementChild.offsetTop + sidebar.lastElementChild.offsetHeight - sidebar.firstElementChild.offsetTop;
      sidebar.classList.add("fill");
      if (sidebarHeight > height) {
        scale = Math.max(scale, Math.min(sidebarHeight / this._layout.SCENE.height, width / keepWidth));
        height = sidebarHeight;
      }
    }
    const visible = width / scale;
    const centre = Math.min(this._layout.SCENE.width - visible / 2, Math.max(visible / 2, (keepLeft + keepRight) / 2));
    scene.style.height = `${height}px`;
    Object.assign(plane.style, { width: `${this._layout.SCENE.width * scale}px`, height: `${this._layout.SCENE.height * scale}px`, left: `${-(centre - visible / 2) * scale}px`, top: `${(height - this._layout.SCENE.height * scale) / 2}px` });
    const inset = Math.max(10, 24 * scale), planeTop = (height - this._layout.SCENE.height * scale) / 2;
    Object.assign(this._id("weather").style, { left: `${(centre - visible / 2) * scale + inset}px`, top: `${Math.max(0, planeTop - this._layout.PHOTO.bleed * scale) - planeTop + inset}px` });
    plane.style.setProperty("--s", scale);
    plane.classList.toggle("compact", scale < 0.6);
    plane.classList.toggle("narrow", narrow);
    this._id("homeButton").closest(".lead").style.top = `${(narrow ? 230 : this._layout.READINGS.home[1]) / this._layout.SCENE.height * 100}%`;
    const homePath = narrow ? "M370 620 H380 Q392 620 392 608 V340 Q392 328 380 328 H290" : this._layout.FLOWS.homeFlow;
    if (this._id("homeFlow").querySelector(".wire").getAttribute("d") !== homePath) {
      for (const part of this._id("homeFlow").querySelectorAll("path")) part.setAttribute("d", homePath);
      this.root.querySelectorAll(".leader")[1].setAttribute("d", narrow ? "M290 230 V328" : this._layout.LEADERS[1]);
      const item = this._flowItems?.find((flow) => flow.id === "homeFlow");
      if (item) item.length = 0;
      this.root.querySelector("#glow-homeFlow")?.remove();
      this._cycle = null;
    }
    const fits = !narrow && centre - visible / 2 <= this._layout.DOUBLE_GARAGE.at[0];
    if (fits !== this._doubleFits) {
      this._doubleFits = fits;
      this._showCars();
    }
    const chargers = this._id("chargers");
    chargers.style.left = `${(this._layout.READINGS.chargers[narrow ? 1 : 0] / this._layout.SCENE.width * 100).toFixed(3)}%`;
    this._stackLifetime(narrow, scale);
    this._alignChargers(narrow);
    const lower = this.root.querySelector(".lower"), planeHeight = this._layout.SCENE.height * scale, spare = (height - planeHeight) / 2;
    const drop = 0;
    lower.style.transform = drop ? `translateY(${drop}px)` : "";
    if (plane.classList.contains("double")) chargers.style.transform = lower.style.transform;
    for (const leader of this.root.querySelectorAll(".lowerLeader"))
      leader.setAttribute("d", leader.dataset.d.replace(/V([\d.]+)/, (_, end) => `V${+end + drop / scale}`));
  }
  // Home Assistant's time zone, or the browser's when it is missing or unknown to the browser.
  get _zone() {
    const zone = this._hass?.config?.time_zone;
    if (zone !== this._zoneName) {
      this._zoneName = zone;
      try {
        this._zoneValid = zone ? (new Intl.DateTimeFormat("en-US", { timeZone: zone }), zone) : void 0;
      } catch (e) {
        this._zoneValid = void 0;
      }
    }
    return this._zoneValid;
  }
  // Day between today's sunrise and sunset (as shown under the chart), or as sun.sun reports without a location.
  _isDay() {
    const { style } = this.config;
    if (style === "day" || style === "night") return style === "day";
    if (this._sunTimes) {
      const now = Date.now();
      return now >= this._sunTimes.rise && now < this._sunTimes.set;
    }
    const sun = this._hass?.states["sun.sun"]?.state;
    return sun ? sun === "above_horizon" : true;
  }
  // The light or dark colours: [theme] forces one, else they follow Home Assistant's dark mode, or the artwork when
  // Home Assistant doesn't report one.
  _isLight() {
    const { theme } = this.config, dark = this._hass?.themes?.darkMode;
    if (theme === "light" || theme === "dark") return theme === "light";
    return typeof dark === "boolean" ? !dark : this._isDay();
  }
  // The cars in the garage: [_carWanted] (from _update) says which are there. With the double garage and room for it
  // (_fitScene), each has its bay; otherwise the single bay shows the first car there. A car with an image of its own
  // is drawn over the empty garage; without one, the existing bay shows the photo's car, the new bay a copy of it.
  _showCars() {
    const wanted = this._carWanted;
    if (!wanted || !this._id("carArt")) return;
    const localCar = !this.config.car_image && !this.config.car;
    const frame = localCar ? { at: [0, -this._layout.PHOTO.top], size: [this._layout.SCENE.width, this._layout.SCENE.height] } : false ? { at: [870, 730], size: [320, 160] } : this._layout.CAR_FRAME;
    for (const [name, value] of Object.entries({ x: frame.at[0], y: this._layout.PHOTO.top + frame.at[1], width: frame.size[0], height: frame.size[1] }))
      this._id("carArt").setAttribute(name, value);
    this._id("carArt").setAttribute("preserveAspectRatio", localCar ? "xMidYMid meet" : "none");
    const day = this._isDay(), time = day ? "day" : "night", ok = (href) => href && !this._failed.has(href);
    const garage = this._doubleGarage ? `${GARAGE_URL}double-${time}.avif` : null;
    const double = this._doubleFits && ok(garage) && this._loaded.has(garage);
    const right = double ? wanted[1] ? 1 : null : wanted[0] ? 0 : wanted[1] ? 1 : null;
    const left = double && wanted[0] ? 0 : null;
    const draw = (id, href, shown) => {
      const art = this._id(id);
      if (href && art.getAttribute("href") !== href) art.setAttribute("href", href);
      art.setAttribute("display", shown ? "inline" : "none");
    };
    draw("doubleArt", this._doubleFits ? garage : null, double);
    const own = right === null ? null : this._carHref(right, day);
    draw("carArt", own, right !== null && ok(own));
    this._id("garageArt").setAttribute("display", right !== null && !ok(own) ? "none" : "inline");
    let second = left === null ? null : this._carHref(left, day);
    if (left !== null && !ok(second)) second = `${GARAGE_URL}car-${time}.avif`;
    draw("carArt2", second, left !== null && ok(second));
    const { ac, dc } = this._chargers ?? {};
    this._id("chargerArt").setAttribute("display", double ? dc ? "inline" : "none" : ac || dc ? "inline" : "none");
    this._id("chargerArt2").setAttribute("display", double && ac ? "inline" : "none");
    if (this._id("plane").classList.contains("double") !== double) {
      this._id("plane").classList.toggle("double", double);
      this._fitScene();
    }
  }
  // tap_action, unless it is absent or does nothing.
  _tapAction() {
    const tap = this.config.tap_action;
    return tap && tap.action !== "none" ? tap : null;
  }
  // A car's name: [key]'s value, or the state of the entity it names. A state that isn't a car's name never goes in
  // the URL; unknown or unavailable leaves the built-in car.
  _carName(key) {
    const car = this.config[key];
    if (!car?.includes(".")) return car;
    const state = this._hass?.states[car]?.state?.trim().toLowerCase();
    if (!state || ["unknown", "unavailable"].includes(state)) return null;
    if (/^[a-z0-9-]+$/.test(state)) return state;
    this._carWarned ??= {};
    if (this._carWarned[key] !== state) console.warn(`sigenergy-flow-card: ${car} is not a car's name: ${state}`);
    this._carWarned[key] = state;
    return null;
  }
  // Car [i]'s image: its car_image, else its car's, which follows the time of day and the car's entity; the second
  // car, given neither, is the first. Null for the built-in car.
  _carHref(i, day) {
    const keys = CARS[i], image = this.config[keys.image], night = this.config[keys.night], car = this._carName(keys.car);
    if (image) return day ? image : night ?? image;
    if (car) return `${CARS_URL}${car}-${day ? "day" : "night"}.avif`;
    if (!i) {
      const condition = this._hass?.states[this._ent("weather")]?.state;
      const selected = this._hass?.states[this.config.vehicle_artwork_entity]?.state;
      const pack = typeof selected === "string" && selected.trim() && !["unknown", "unavailable", ".", ".."].includes(selected) && !/[\\/]/.test(selected) ? selected : "honda-e";
      return this._houseImage(condition, day).replace(HOUSE_WEATHER_PATH, `${HOUSE_CAR_PATH}${encodeURIComponent(pack)}/`).replace(".webp?", ".png?");
    }
    return i && !this.config[keys.car] ? this._carHref(0, day) : null;
  }
  _updateScene() {
    const day = this._isDay();
    this.toggleAttribute("day", day);
    this.toggleAttribute("light", this._isLight());
    const condition = this._hass?.states[this._ent("weather")]?.state;
    const image = this._houseImage(condition, day);
    if (!this._shown.has("scene")) return;
    this._showCars();
    if (this._sceneFile === image) return;
    this._sceneFile = image;
    for (const id of ["chargerArt", "chargerArt2"]) this._id(id).setAttribute("href", this._layout.ARTWORK[day ? "charger_day.png" : "charger_night.png"].href);
    const garage = this._layout.ARTWORK[day ? "garage_day.png" : "garage_night.png"];
    for (const [name, value] of Object.entries({ href: garage.href, x: garage.at[0], y: this._layout.PHOTO.top + garage.at[1], width: garage.size[0], height: garage.size[1] }))
      this._id("garageArt").setAttribute(name, value);
    for (const photo of this.root.querySelectorAll(".photo")) photo.setAttribute("href", image);
  }
  // The weather entity's condition as an icon, and its current temperature.
  _updateWeather() {
    const state = this._hass.states[this._ent("weather")];
    const condition = state && !["unknown", "unavailable"].includes(state.state) ? state.state : null;
    const temperature = Number.parseFloat(state?.attributes?.temperature);
    const unit = state?.attributes?.temperature_unit ?? this._hass.config?.unit_system?.temperature ?? "";
    const icon = weatherIcon(condition, this._isDay());
    this._id("weather").hidden = !icon && !Number.isFinite(temperature);
    this._text("weatherTemp", Number.isFinite(temperature) ? `${Math.round(temperature)} ${unit}`.trim() : "");
    if (this._weatherKey === icon) return;
    this._weatherKey = icon;
    this._id("weatherIcon").innerHTML = icon;
  }
  _id(id) {
    return this.root.getElementById(id);
  }
  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId } }));
  }
  _has(id) {
    return !!id && !!this._hass?.states[id];
  }
  // Entity for an `entities:` key: the configured one, else the first available default; null when disabled or for
  // the battery's keys without a battery.
  _ent(key) {
    if (!this.config.battery_present && BATTERY_KEYS.has(key)) return null;
    const set = this.config.entities?.[key];
    if (set === false || set === null) return null;
    if (set) return set;
    if (key === "solar_forecast_today" && this._forecastToday()) return this._forecastToday();
    const ids = this._backend.entities[key];
    return ids.find((id) => !["unknown", "unavailable", void 0].includes(this._hass?.states[id]?.state)) ?? ids[0] ?? null;
  }
  _num(id) {
    const s = id ? this._hass?.states[id]?.state : void 0;
    return s === void 0 || s === null || s === "" || ["unknown", "unavailable", "none"].includes(String(s).toLowerCase()) ? null : Number.isFinite(Number(s)) ? Number(s) : null;
  }
  // Rewriting unchanged text under the pointer between press and release cancels the click.
  _text(id, v) {
    this._setText(this._id(id), v);
  }
  // Status parts sit on one line, or one per line when the scene is small.
  _parts(id, parts) {
    const el = this._id(id), list2 = parts.filter(Boolean);
    if (el.dataset.parts === list2.join("\n")) return;
    el.dataset.parts = list2.join("\n");
    el.replaceChildren(...list2.map((text3) => Object.assign(document.createElement("span"), { textContent: text3 })));
  }
  _setText(el, v) {
    if (el.textContent !== String(v)) el.textContent = v;
  }
  // Value in kW or kWh when the entity reports W, Wh, MW or MWh.
  _scaled(id) {
    const v = this._num(id);
    return v === null ? null : v * this._factor(id);
  }
  _factor(id) {
    return { W: 1e-3, Wh: 1e-3, MW: 1e3, MWh: 1e3 }[this._hass?.states[id]?.attributes?.unit_of_measurement] ?? 1;
  }
  // Time until the battery reaches its charge cut-off SOC while charging, or its discharge cut-off SOC while
  // discharging, at the current power, as "1h10m". While idle, it is how long the battery would run the home in a power
  // cut, down to its Backup SOC: the home's consumption plus the base load learnt by _learnOverhead, and nothing until it
  // has been learnt. Empty when unknown, at the limit or 100 hours or more. Without the cut-off and backup entities, it
  // counts to 100% and 0%.
  _batteryRemaining(bat, soc, home) {
    const cap = this._scaled(this._ent("battery_capacity"));
    if (bat === null || soc === null || cap === null) return "";
    const idle = Math.abs(bat) <= 0.025, overhead = this._overhead();
    if (idle && overhead.samples < 10) return "";
    const charging = bat > 0.025, power = idle ? home === null ? 0 : home + overhead.kw : Math.abs(bat);
    if (power <= 0.025) return "";
    const cutOff = this._num(this._ent(charging ? "battery_charge_cut_off_soc" : idle ? "battery_backup_soc" : "battery_discharge_cut_off_soc")) ?? (charging ? 100 : 0);
    const minutes = Math.round((charging ? cutOff - soc : soc - cutOff) / 100 * cap / power * 60);
    return minutes > 0 && minutes < 6e3 ? `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}m` : "";
  }
  // While the battery alone supplies the home (discharging, with no solar, grid or charger flow), what it supplies
  // beyond the home's consumption is the base load of the inverters and the system. A running average of it, in kW, is
  // kept in the browser, at most a sample every 30 s, for the remaining time while idle.
  _learnOverhead(pv, imp, exp, bat, ac, dc, home) {
    const now = Date.now();
    if (now - (this._overheadAt ?? 0) < 3e4 || bat === null || home === null || bat > -0.1 || home < 0.1) return;
    if ((pv ?? 0) > 0.05 || Math.max(imp ?? 0, exp ?? 0) > 0.05 || Math.abs(ac ?? 0) > 0.05 || Math.abs(dc ?? 0) > 0.05) return;
    const kw = -bat - home;
    if (kw < 0 || kw > 1) return;
    this._overheadAt = now;
    const { kw: average, samples } = this._overhead();
    this._overheadValue = { kw: samples ? average + (kw - average) / Math.min(samples + 1, 100) : kw, samples: samples + 1 };
    try {
      localStorage.setItem(OVERHEAD_KEY, JSON.stringify(this._overheadValue));
    } catch (e) {
    }
  }
  _overhead() {
    if (!this._overheadValue) {
      let stored = null;
      try {
        stored = JSON.parse(localStorage.getItem(OVERHEAD_KEY));
      } catch (e) {
      }
      this._overheadValue = stored && stored.kw >= 0 && stored.kw <= 1 && stored.samples > 0 ? stored : { kw: 0, samples: 0 };
    }
    return this._overheadValue;
  }
  // Battery power with charging positive, whatever the source's sign convention.
  _batterySign() {
    return this.config.battery_power_invert ? -1 : 1;
  }
  _pvEntity(i, key) {
    return this._pv[i][key];
  }
  // HOME is the balance of the other flows for a backend without a home entity (sigenergy2mqtt when the inverter
  // doesn't provide General Load Power), unless home_power is set: what solar, grid and battery supply less the chargers.
  _homeFromBalance() {
    return !!this._backend.homeBalance && this.config.entities?.home_power === void 0 && !this._has(this._ent("home_power"));
  }
  // Home consumption in kW.
  _homePower() {
    if (!this._homeFromBalance()) return this._scaled(this._ent("home_power"));
    const kw = (key) => this._scaled(this._ent(key));
    const pv = kw("pv_power"), bat = this.config.battery_present ? kw("battery_power") : 0, imp = kw("grid_import_power"), exp = kw("grid_export_power");
    if (pv === null || bat === null || imp === null && exp === null) return null;
    return Math.max(0, pv + (imp ?? 0) - (exp ?? 0) - bat * this._batterySign() - (kw("ac_charger_power") ?? 0) - (kw("dc_charger_power") ?? 0));
  }
  _updateHome() {
    if (!this._hass || !this._id("homeDialog")?.open) return;
    const home = this._homePower();
    const loads = this._homeLoads().map((item) => {
      const entity4 = typeof item === "string" ? item : item.entity;
      const name = typeof item === "object" && item.name || this._hass.entities?.[entity4]?.name || this._hass.states[entity4]?.attributes?.friendly_name || entity4;
      const icon = typeof item === "object" && item.icon || this._hass.states[entity4]?.attributes?.icon || "";
      return { entity: entity4, name, icon, parent: item.parent ?? null, kw: this._scaled(entity4) };
    }).sort((a, b) => (b.kw ?? -Infinity) - (a.kw ?? -Infinity));
    const measured = loads.reduce((sum, l) => sum + (l.parent ? 0 : Math.max(0, l.kw ?? 0)), 0);
    const scale = Math.max(home ?? 0, measured, 1e-3);
    const other = home === null ? null : home - measured;
    const drawing = loads.filter((l) => l.kw !== null && l.kw >= 5e-3);
    const shown = new Set(drawing.map((l) => l.entity)), rows = [];
    const place = (l, depth) => {
      rows.push(this._loadRow(l, l.entity, scale, home, depth));
      for (const child of drawing) if (child.parent === l.entity) place(child, depth + 1);
    };
    for (const l of drawing) if (!shown.has(l.parent)) place(l, 0);
    if (!drawing.length) rows.push(this._loadsEmpty ??= Object.assign(document.createElement("div"), { className: "muted", textContent: "No listed load is drawing power" }));
    if (other !== null && other >= 5e-3) rows.push(this._loadRow({ name: "Other (unmeasured)", icon: "", kw: other }, null, scale, home));
    const list2 = this._id("homeLoads");
    if (rows.length !== list2.children.length || rows.some((row, i) => row !== list2.children[i])) list2.replaceChildren(...rows);
    this._text("homeTotal", this._power(home));
    this._text("homeMeasured", home === null || home <= 0 ? "" : `Measured ${formatPower(measured)} · ${Math.round(Math.min(measured / home, 1) * 100)}% of home consumption`);
    this._id("homeWarn").hidden = home === null || measured <= home + Math.max(0.1, home * 0.1);
  }
  // The loads HOME lists: home_entities, else (left out or empty) the Energy dashboard's individual devices that have a
  // power sensor. The chargers are left out: HOME doesn't include them. A device's parent is its Upstream device's
  // power sensor, when that one is listed.
  _homeLoads() {
    const list2 = this.config.home_entities;
    if (!Array.isArray(list2)) return [];
    if (list2.length) return list2;
    const chargers = /* @__PURE__ */ new Set([this._ent("ac_charger_power"), this._ent("dc_charger_power")]);
    const devices = (this._energyDevices ?? []).filter((d) => typeof d.stat_rate === "string" && !chargers.has(d.stat_rate));
    const rates = new Map(devices.map((d) => [d.stat_consumption, d.stat_rate]));
    return devices.map((d) => ({ entity: d.stat_rate, name: d.name, parent: rates.get(d.included_in_stat) ?? null }));
  }
  // The Energy dashboard's individual devices, for HOME when home_entities is left out. HA before 2025.12 has no
  // device power sensor, and no saved energy preferences is an error: both leave HOME a plain label.
  // The Energy dashboard's preferences: its individual devices, for HOME when home_entities is left out, and the solar
  // forecast it uses, for the Solar forecast tile.
  async _loadEnergyDevices() {
    const home = this._shown.has("scene") && this.config.home_entities?.length === 0;
    if (!home && !this._shown.has("tiles") || typeof this._hass?.callWS !== "function") return;
    this._energyDevicesAt = Date.now();
    const forecast = this._ent("solar_forecast_today");
    try {
      const prefs = await this._hass.callWS({ type: "energy/get_prefs" });
      this._energyDevices = prefs?.device_consumption ?? [];
      this._forecastEntries = new Set((prefs?.energy_sources ?? []).flatMap((source) => source.type === "solar" ? source.config_entry_solar_forecast ?? [] : []));
    } catch {
      this._energyDevices ??= [];
    }
    if (!this._hass) return;
    this._update();
    this._updateHome();
    if (this._shown.has("tiles") && this._ent("solar_forecast_today") !== forecast) {
      this._loadForecast();
      this._loadForecastWeek();
    }
  }
  // The today sensor of the solar forecast the Energy dashboard uses (Forecast.Solar's or Solcast's), if it has one.
  _forecastToday() {
    const entries = this._forecastEntries, registry = this._hass?.entities, devices = this._hass?.devices;
    if (!entries?.size || !registry || !devices) return null;
    const cache = this._forecastTodayCache;
    if (cache?.registry !== registry || cache.entries !== entries) {
      const entry = Object.values(registry).find((e) => ["energy_production_today", "total_kwh_forecast_today"].includes(e.translation_key) && devices[e.device_id]?.config_entries?.some((id2) => entries.has(id2)));
      this._forecastTodayCache = { registry, entries, id: entry?.entity_id ?? null };
    }
    const id = this._forecastTodayCache.id;
    return id && this._has(id) ? id : null;
  }
  // Rows are kept per entity and updated in place, so a click is not lost to a refresh.
  _loadRow(load, entity4, scale, home, depth = 0) {
    const key = entity4 ?? "";
    let row = this._loadRows.get(key);
    if (!row) {
      row = document.createElement("button");
      row.className = entity4 ? "load" : "load other";
      if (entity4) Object.assign(row.dataset, { entity: entity4 }), row.title = entity4;
      else row.tabIndex = -1;
      row.innerHTML = '<span class="name"><span></span></span><span></span><span class="pct"></span><span class="bar"><i></i></span>';
      this._loadRows.set(key, row);
    }
    row.style.marginLeft = depth ? `${depth * 18}px` : "";
    const [name, value, pct, bar] = row.children;
    let icon = name.querySelector("ha-icon");
    if (load.icon && !icon) name.prepend(icon = document.createElement("ha-icon"));
    if (icon && icon.getAttribute("icon") !== load.icon) load.icon ? icon.setAttribute("icon", load.icon) : icon.remove();
    this._setText(name.lastElementChild, load.name);
    this._setText(value, formatPower(load.kw));
    this._setText(pct, home === null || home <= 0 ? "" : `${Math.round(Math.max(0, load.kw) / home * 100)}%`);
    bar.firstChild.style.width = `${(Math.max(0, load.kw) / scale * 100).toFixed(1)}%`;
    return row;
  }
  // A string is fitted when at least one of its entities exists in Home Assistant.
  _pvFitted(i) {
    return PV_KEYS.some((key) => this._has(this._pv[i][key]));
  }
  _updatePv() {
    if (!this._hass || !this._id("pvDialog")?.open) return;
    const digits = { voltage: 1, current: 2, power: 2, daily_energy: 2, accumulated_energy: 2 };
    const sums = { power: null, daily_energy: null, accumulated_energy: null };
    this._pv.forEach((_, i) => {
      const fitted2 = this._pvFitted(i);
      this._id(`pvRow${i}`).hidden = !fitted2;
      this._id(`pvLegend${i}`).hidden = !fitted2;
      if (!fitted2) return;
      for (const key of Object.keys(digits)) {
        const id = this._pvEntity(i, key);
        const v = key === "voltage" || key === "current" ? this._num(id) : this._scaled(id);
        this._text(`pv${i}_${key}`, v === null ? "—" : v.toFixed(digits[key]));
        if (key in sums && v !== null) sums[key] = (sums[key] ?? 0) + v;
      }
    });
    const kw = (key) => this._scaled(this._ent(key));
    const third = { power: kw("third_party_pv_power"), daily_energy: kw("third_party_pv_daily_energy"), accumulated_energy: kw("third_party_pv_lifetime_energy") };
    const totals = {
      power: kw("pv_power"),
      daily_energy: this._pvTotal("daily_pv_energy", "third_party_pv_daily_energy"),
      accumulated_energy: this._pvTotal("stat_pv", "third_party_pv_lifetime_energy")
    };
    const own = {
      power: kw("pv_strings_power") ?? sums.power,
      daily_energy: sums.daily_energy,
      accumulated_energy: kw("pv_strings_lifetime_energy") ?? sums.accumulated_energy
    };
    for (const [key, v] of Object.entries(own)) {
      const total = totals[key] ?? (v === null ? null : v + (third[key] ?? 0));
      this._text(`pvTotal_${key}`, total === null ? "—" : total.toFixed(2));
      this._text(`pvThird_${key}`, third[key] === null ? "—" : third[key].toFixed(2));
    }
    const strings = sums.accumulated_energy === null ? null : sums.accumulated_energy + (third.accumulated_energy ?? 0);
    const ratio = strings === null || !(totals.accumulated_energy > 0) ? 1 : strings / totals.accumulated_energy;
    this._id("pvLifetimeNote").hidden = ratio >= 0.95 && ratio <= 1.05;
    const fitted = this._hasThirdPartyPv();
    this._id("pvThirdRow").hidden = !fitted;
    this._id("pvLegendThird").hidden = !fitted || !this._has(this._ent("third_party_pv_power"));
  }
  // A third-party inverter is fitted when its sensors have recorded any energy or power: the integrations create some
  // of them, reading 0, on systems without one.
  _hasThirdPartyPv() {
    return ["third_party_pv_lifetime_energy", "third_party_pv_daily_energy", "third_party_pv_power"].some((key) => (this._scaled(this._ent(key)) ?? 0) > 5e-3);
  }
  // The entities whose sum is the solar total of [key]: its entity, plus the third-party inverter's [thirdKey] when
  // [key] is left at a default that leaves that inverter out and one is fitted. An entity set in the config is the
  // total as it is. For [statistics], a missing third-party lifetime counter (Sigenergy Local Modbus creates it
  // disabled) gives way to the third-party daily sensor, whose statistics give the same energy per period.
  _pvSources(key, thirdKey, statistics = false) {
    const id = this._ent(key);
    if (!id) return [];
    if (this.config.entities?.[key] !== void 0 || !SIGEN_ONLY_PV.has(id) || !this._hasThirdPartyPv()) return [id];
    let third = this._ent(thirdKey);
    if (statistics && !(third && this._has(third)) && thirdKey === "third_party_pv_lifetime_energy" && this.config.entities?.[thirdKey] === void 0)
      third = this._ent("third_party_pv_daily_energy");
    return third && this._has(third) ? [id, third] : [id];
  }
  // The solar total of [key], in kW or kWh; null without its own entity's value.
  _pvTotal(key, thirdKey) {
    const [own, ...rest] = this._pvSources(key, thirdKey).map((id) => this._scaled(id));
    return own === null || own === void 0 ? null : rest.reduce((sum, v) => sum + (v ?? 0), own);
  }
  // The phases: grid_phases when set, else the last phase whose voltage or grid power isn't 0 (a single-phase system
  // can have phase B and C entities that read 0), else 1 when phase A has an entity; 0 is none.
  _gridPhases() {
    const set = Number(this.config.grid_phases);
    if ([1, 2, 3].includes(set)) return set;
    const live = (phase) => (this._num(this._ent(`grid_phase_${phase}_voltage`)) ?? 0) > 0 || Math.abs(this._num(this._ent(`grid_phase_${phase}_active_power`)) ?? 0) > 0;
    const last = GRID_PHASES.map(live).lastIndexOf(true);
    if (last >= 0) return last + 1;
    return ["voltage", "current", "active_power"].some((kind) => this._has(this._ent(`grid_phase_a_${kind}`))) ? 1 : 0;
  }
  // Beside GRID: the grid_voltage entity, else the phases' average voltage, as "(231V)"; it wraps below GRID in the
  // narrow layout.
  _gridLabel(phases) {
    const set = this._ent("grid_voltage");
    const ids = set ? [set] : GRID_PHASES.slice(0, phases).map((phase) => this._ent(`grid_phase_${phase}_voltage`));
    const values = ids.map((id) => this._num(id)).filter((v) => v !== null);
    if (!values.length) return "";
    const unit = this._hass.states[ids[0]]?.attributes?.unit_of_measurement ?? (set ? "" : "V");
    return `(${Math.round(values.reduce((a, b) => a + b, 0) / values.length)}${unit})`;
  }
  // The entities a Grid dialog reading comes from: power is voltage × current.
  _gridIds(phase, kind) {
    if (kind === "power_factor") return [this._ent("grid_power_factor")];
    return (kind === "power" ? ["voltage", "current"] : [kind]).map((k) => this._ent(`grid_phase_${phase}_${k}`));
  }
  _gridValue(phase, kind) {
    if (kind === "active_power") return this._scaled(this._ent(`grid_phase_${phase}_active_power`));
    const [first, second] = this._gridIds(phase, kind).map((id) => this._num(id));
    return kind !== "power" ? first : first === null || second === null ? null : first * second / 1e3;
  }
  _gridAvailable(phase, kind) {
    return this._gridIds(phase, kind).every((id) => this._has(id));
  }
  _updateGrid() {
    if (!this._hass || !this._id("gridDialog")?.open) return;
    const phases = Math.max(1, this._gridPhases()), pick = this._gridPick;
    for (const kind of GRID_KINDS) {
      const shown = GRID_PHASES.slice(0, phases).some((phase) => this._gridAvailable(phase, kind));
      for (const el of this._id("gridDialog").querySelectorAll(`[data-column="${kind}"]`)) el.hidden = !shown;
      if (kind === "active_power") this._id("gridNote").hidden = !shown;
    }
    GRID_PHASES.forEach((phase, i) => {
      this._id(`gridRow_${phase}`).hidden = i >= phases;
      for (const kind of GRID_KINDS) {
        const cell = this._id(`grid_${phase}_${kind}`), v = this._gridValue(phase, kind);
        this._setText(cell, v === null ? "—" : v.toFixed(kind === "voltage" ? 1 : 2));
        cell.disabled = !this._gridAvailable(phase, kind);
        cell.setAttribute("aria-pressed", pick.phase === phase && pick.kind === kind);
      }
    });
    const pfId = this._ent("grid_power_factor"), pf = this._num(pfId), button = this._id("gridPf");
    button.hidden = !this._has(pfId);
    button.setAttribute("aria-pressed", pick.kind === "power_factor");
    this._text("gridPfValue", pf === null ? "—" : pf.toFixed(2));
  }
  // The last 24 hours of the chosen reading; power is voltage × current at each time either changed.
  // Without the chosen reading's entities, the first available reading is charted.
  async _loadGridHistory() {
    if (!this._hass) return;
    const available = ({ phase: phase2, kind: kind2 }) => kind2 === "power_factor" ? this._has(this._ent("grid_power_factor")) : this._gridAvailable(phase2, kind2);
    if (!available(this._gridPick)) {
      const first = GRID_PHASES.flatMap((phase2) => GRID_KINDS.map((kind2) => ({ phase: phase2, kind: kind2 }))).find(available);
      if (first) {
        this._gridPick = first;
        this._updateGrid();
      }
    }
    const { phase, kind } = this._gridPick, ids = this._gridIds(phase, kind), unit = GRID_UNITS[kind];
    const name = kind === "power_factor" ? "Power factor" : `Phase ${phase.toUpperCase()} ${GRID_NAMES[kind]}`;
    this._text("gridChartTitle", `${name}${unit ? ` (${unit})` : ""}`);
    if (!ids.every((id) => this._has(id))) {
      this._id("gridChart").replaceChildren();
      this._text("gridChartStatus", "Not available");
      return;
    }
    await this._dialogChart("gridChart", "gridChartStatus", "No recorded history in the last 24 hours", ids, ([first, second]) => {
      if (kind === "active_power") {
        const factor = this._factor(ids[0]);
        return [{ points: first.map((p) => ({ t: p.t, v: p.v * factor })), color: "var(--c-grid)", name, unit, digits: 2, note: (v) => v > 5e-3 ? "import" : v < -5e-3 ? "export" : "" }];
      }
      const points = kind !== "power" ? first : [...new Set([...first, ...second].map((p) => p.t))].sort((a, b) => a - b).map((t) => ({ t, volts: this._valueAt(first, t), amps: this._valueAt(second, t) })).filter((p) => p.volts !== null && p.amps !== null).map((p) => ({ t: p.t, v: p.volts * p.amps / 1e3 }));
      return [{ points, color: "var(--c-grid)", name, unit, digits: kind === "voltage" || kind === "current" ? 1 : 2 }];
    }, void 0, { hours: 24, fit: kind === "voltage" || kind === "current" || kind === "power_factor", signed: kind === "active_power" });
  }
  // Stored energy is SOC × rated capacity; no sensor reports it directly.
  _updateEnergy() {
    if (!this._hass || !this._id("energyDialog")?.open) return;
    const soc = this._num(this._socEntity), cap = this._scaled(this._ent("battery_capacity"));
    this._text("energyNow", soc === null || cap === null ? "—" : `${(soc * cap / 100).toFixed(1)} kWh`);
    this._text("energyOf", cap === null ? "" : `of ${cap.toFixed(1)} kWh rated capacity${soc === null ? "" : ` · ${soc.toFixed(1)}%`}`);
  }
  async _loadEnergyHistory() {
    if (!this._hass) return;
    const cap = this._scaled(this._ent("battery_capacity"));
    if (cap === null) {
      this._text("energyChartStatus", "Rated capacity unavailable");
      return;
    }
    if (!this._socEntity) {
      this._text("energyChartStatus", "Battery SOC not configured");
      return;
    }
    await this._dialogChart(
      "energyChart",
      "energyChartStatus",
      "No recorded battery history today",
      [this._socEntity],
      ([points]) => [{ points: points.map((p) => ({ t: p.t, v: p.v * cap / 100 })), color: "var(--c-battery)", name: "Stored", unit: "kWh" }],
      Math.ceil(cap / 2) * 2
    );
  }
  // Today's solar forecast, the latest; today's production so far against the forecast up to now, the current hour
  // counted pro rata; and the last 7 days' production against their forecasts. Without the forecast entity, the total
  // is Home Assistant's solar forecast's, else the average production of the last 7 days, without the ratios; with the
  // entity disabled, there is no tile. Without any of them, Solar produced takes both columns.
  // The forecast up to now adds up each past hour's forecast as recorded during that hour by the forecast's sensor
  // for the current hour, since Home Assistant's solar forecast drops an hour once it has passed; without that
  // sensor, it is Home Assistant's solar forecast for the hours it still has.
  _updateForecastTile() {
    const id = this._ent("solar_forecast_today"), hours = this._solarHours, recorded = this._forecastRecorded, now = Date.now();
    if (recorded) {
      const live = this._num(recorded.id), points = recorded.points;
      if (live !== null && live !== points[points.length - 1].v) points.push({ t: now, v: live });
    }
    const tile = this._id("forecastStat"), view = this._view();
    if (!tile) return;
    tile.disabled = !view.live;
    if (!view.live) {
      const tiles = this._tiles?.key === view.key ? this._tiles : null;
      const actual2 = tiles?.values?.get("dayPv") ?? null, forecast = view.range === "Day" ? tiles?.forecast ?? null : null;
      tile.hidden = forecast === null;
      this._id("dayPv").closest(".stat").classList.toggle("wide", tile.hidden);
      if (tile.hidden) return;
      this._text("dayForecast", this._energy(forecast));
      this._parts("forecastPerf", [actual2 !== null && forecast >= 0.1 ? `(Perf: ${Math.round(actual2 / forecast * 100)}%)` : ""]);
      return;
    }
    const stale = this._stale(id);
    let total = this._today(id);
    const expected = id ? this._forecastSoFar(now) : null;
    if (id && hours) total ??= [...hours.values()].reduce((a, b) => a + b, 0);
    const average = id && total === null && !stale ? this._pvWeekAverage ?? null : null;
    total ??= average;
    tile.hidden = total === null && !stale;
    this._id("dayPv").closest(".stat").classList.toggle("wide", tile.hidden);
    if (tile.hidden) return;
    this._text("dayForecast", total === null ? "—" : this._energy(total));
    const actual = this._pvTotal("daily_pv_energy", "third_party_pv_daily_energy"), week = this._forecastWeek;
    const ratio = (a, f) => `${Math.round(a / f * 100)}%`;
    this._parts("forecastPerf", average !== null ? ["(7-day average)"] : [actual !== null && expected >= 0.1 ? `(Perf today: ${ratio(actual, expected)})` : "", week ? `(Perf 7 days: ${ratio(week.actual, week.forecast)})` : ""]);
    this._updateForecastDialog();
  }
  // Today's forecast up to [now], in kWh: Home Assistant's solar forecast up to now while it has no gap; else the day's
  // forecast less its remaining-today sensor, so that by the evening it is the day's forecast, as a past day shows it,
  // plus the hourly forecast for the time since that sensor last changed, pro rata. Without that sensor, the forecast
  // recorded hour by hour.
  _forecastSoFar(now) {
    const slots = this._slotsUpTo(now);
    if (slots !== null) return slots;
    const remainingId = this._forecastEntity("energy_production_today_remaining", "forecast_remaining_today");
    const total = this._today(this._ent("solar_forecast_today")), remaining = remainingId ? this._today(remainingId) : null;
    if (total === null || remaining === null) return this._forecastUpTo(now);
    const since = Date.parse(this._hass.states[remainingId].last_updated);
    let sum = Math.max(0, total - remaining);
    for (const [hour, kwh] of Number.isFinite(since) ? this._solarHours ?? [] : [])
      sum += kwh * Math.max(0, Math.min(now, hour + 36e5) - Math.max(since, hour)) / 36e5;
    return sum;
  }
  // A forecast sensor not updated since midnight still holds yesterday's forecast (Forecast.Solar updates hourly from
  // its last fetch, not at midnight).
  _stale(id) {
    return Date.parse(this._hass?.states[id]?.last_updated) < zoneMidnight(Date.now(), this._zone).getTime();
  }
  // A forecast sensor's reading for today, in kWh: null while it is yesterday's.
  _today(id) {
    return this._stale(id) ? null : this._scaled(id);
  }
  // Home Assistant's solar forecast from today's midnight up to [t], in kWh, each entry (half an hour for Solcast, an
  // hour for Forecast.Solar) lasting until the next and the one at [t] counted pro rata; null without one, or with an
  // entry missing before [t] (an interval longer than the usual one).
  _slotsUpTo(t) {
    const slots = this._solarSlots?.filter(([start]) => start < t);
    if (!slots?.length) return null;
    const counts = /* @__PURE__ */ new Map();
    for (let i = 1; i < this._solarSlots.length; i++) {
      const gap = this._solarSlots[i][0] - this._solarSlots[i - 1][0];
      counts.set(gap, (counts.get(gap) ?? 0) + 1);
    }
    const step = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 36e5;
    let sum = 0;
    for (let i = 0; i < slots.length; i++) {
      const [start, kwh] = slots[i];
      let length = (this._solarSlots[i + 1]?.[0] ?? start + step) - start;
      if (length > step * 1.5) {
        if (t > start + step) return null;
        length = step;
      }
      sum += kwh * Math.min(1, (t - start) / length);
    }
    return sum;
  }
  // The forecast's production from today's midnight up to [t] (now or earlier), in kWh: Home Assistant's solar forecast
  // while it has no gap; else, the hour at [t] counted pro rata, each hour's forecast as the forecast's sensor for the
  // current hour recorded it up to [t], else Home Assistant's solar forecast for the hours it still has; null without
  // either.
  _forecastUpTo(t) {
    const slots = this._slotsUpTo(t);
    if (slots !== null) return slots;
    const recorded = this._forecastRecorded, hours = this._solarHours;
    let sum = 0;
    if (recorded) {
      const { points, factor } = recorded;
      const at = (time) => {
        let v = null;
        for (const p of points) if (p.t <= time) v = p.v;
        else break;
        return v ?? 0;
      };
      for (let hour = zoneMidnight(t, this._zone).getTime(); hour < t; hour += 36e5)
        sum += at(Math.min(hour + 36e5, t) - 1) * factor * Math.min(1, (t - hour) / 36e5);
      return sum;
    }
    if (!hours) return null;
    for (const [hour, kwh] of hours) sum += kwh * Math.min(1, Math.max(0, (t - hour) / 36e5));
    return sum;
  }
  // Solar performance dialog: today's performance, as the Solar forecast tile shows it, and its figures.
  _updateForecastDialog() {
    if (!this._hass || !this._id("forecastDialog")?.open) return;
    const id = this._ent("solar_forecast_today"), now = Date.now();
    const actual = this._pvTotal("daily_pv_energy", "third_party_pv_daily_energy"), expected = id ? this._forecastSoFar(now) : null;
    const total = this._today(id) ?? (this._solarHours ? [...this._solarHours.values()].reduce((a, b) => a + b, 0) : null);
    this._text("forecastPerfNow", actual !== null && expected >= 0.1 ? `${Math.round(actual / expected * 100)}%` : "—");
    this._text("forecastSummary", [
      actual === null ? "" : `${this._kwh(actual)} produced`,
      expected === null ? "" : `${this._kwh(expected)} forecast up to now`,
      total === null ? "" : `${this._kwh(total)} forecast today`
    ].filter(Boolean).join(" · "));
    this._id("forecastEntity").hidden = !this._has(id);
  }
  // Today's solar produced and the forecast up to each moment, both cumulative, the forecast continuing dashed to the
  // end of the day from Home Assistant's solar forecast; the tip adds the performance against that forecast.
  async _loadForecastChart() {
    if (!this._hass) return;
    const ids = this._pvSources("daily_pv_energy", "third_party_pv_daily_energy").filter((id) => this._has(id));
    if (!ids.length || !this._ent("solar_forecast_today")) {
      this._text("forecastChartStatus", "Solar forecast not configured");
      return;
    }
    await this._dialogChart("forecastChart", "forecastChartStatus", "No recorded solar history today", ids, (sources) => {
      const now = Date.now(), midnight = zoneMidnight(now, this._zone).getTime();
      const counters = sources.map((points, i) => {
        const factor = this._factor(ids[i]);
        const reset = points.reduce((last, p, j) => j && p.v < points[j - 1].v ? j : last, 0);
        return points.slice(reset).map((p) => ({ t: p.t, v: p.v * factor }));
      });
      const times = [...new Set(counters.flat().map((p) => p.t))].sort((a, b) => a - b);
      const produced = times.map((t) => ({ t, v: counters.reduce((sum2, points) => sum2 + (this._valueAt(points, t) ?? 0), 0) }));
      const hourly = [];
      for (let t = midnight; t < now; t += 36e5) hourly.push(t);
      const forecast = [...hourly, now].map((t) => ({ t, v: this._forecastUpTo(t) ?? 0 }));
      const ahead = [forecast[forecast.length - 1]], hours = this._solarHours ?? /* @__PURE__ */ new Map();
      const current = hourly[hourly.length - 1] ?? midnight, left = (this._forecastRecorded ? this._scaled(this._forecastRecorded.id) ?? 0 : hours.get(current) ?? 0) * Math.max(0, (current + 36e5 - now) / 36e5);
      let sum = ahead[0].v + left;
      ahead.push({ t: current + 36e5, v: sum });
      for (const [t, kwh] of [...hours].filter(([t2]) => t2 > current).sort((a, b) => a[0] - b[0])) {
        if (t > ahead[ahead.length - 1].t) ahead.push({ t, v: sum });
        sum += kwh;
        ahead.push({ t: t + 36e5, v: sum });
      }
      const perf = produced.map((p) => ({ t: p.t, f: this._forecastUpTo(p.t) ?? 0, v: p.v })).filter((p) => p.f >= 0.1).map((p) => ({ t: p.t, v: p.v / p.f * 100 }));
      const flats = (points, rose2) => {
        const up = points.map((p, i) => i > 0 && p.v - points[i - 1].v > 1e-6), last = up.lastIndexOf(true), breaks = [];
        for (let i = 1; i < last; i++) {
          if (up[i]) rose2 = true;
          else if (rose2) breaks.push({ start: points[i - 1].t, end: points[i].t });
        }
        return breaks.length ? { breaks } : {};
      };
      const rose = forecast.some((p, i) => i && p.v - forecast[i - 1].v > 1e-6);
      return [
        { points: produced, color: "var(--c-solar)", name: "Produced", unit: "kWh", digits: 2 },
        { points: forecast, color: "var(--sub)", name: "Forecast", unit: "kWh", digits: 2, ...flats(forecast, false) },
        { points: ahead, color: "var(--sub)", name: "Forecast", unit: "kWh", digits: 2, forecast: true, ...flats(ahead, rose) },
        { points: perf, color: "var(--c-solar)", name: "Performance", unit: "%", digits: 0, tipOnly: true }
      ];
    });
  }
  // A sensor of the forecast on the same device as solar_forecast_today, found by any of its [keys] (translation keys,
  // e.g. Forecast.Solar's energy_production_today_remaining and Solcast's forecast_remaining_today).
  _forecastEntity(...keys) {
    const registry = this._hass?.entities, device = registry?.[this._ent("solar_forecast_today")]?.device_id;
    if (!device) return null;
    const patterns = keys.map((key) => new RegExp(`${key}(_\\d+)?$`));
    const entry = Object.values(registry).find((e) => e.device_id === device && (keys.includes(e.translation_key) || patterns.some((p) => p.test(e.entity_id))));
    return entry && this._has(entry.entity_id) ? entry.entity_id : null;
  }
  // The previous 7 days' solar production and forecasts, today left out. A day's forecast is the last state the
  // forecast entity recorded that day, its latest; a day's production is the change of the solar lifetime counters.
  // Days missing either are left out of the ratio; the average production counts every day with production data.
  async _loadForecastWeek() {
    const request = this._forecastWeekRequest = (this._forecastWeekRequest ?? 0) + 1;
    this._forecastWeek = this._pvWeekAverage = null;
    const id = this._ent("solar_forecast_today"), pv = this._pvSources("stat_pv", "third_party_pv_lifetime_energy", true).filter((source) => this._has(source));
    if (!id || !pv.length || typeof this._hass.callWS !== "function" || typeof this._hass.callApi !== "function") return;
    const zone = this._zone, today = zoneMidnight(Date.now(), zone), day = zoneParts(today, zone), from = zoneDate(zone, day.y, day.m, day.d - 7);
    try {
      const [{ data }, statistics] = await Promise.all([
        this._has(id) ? this._history([id], from) : { data: [] },
        this._statistics(pv, from, today, "day", ["change"])
      ]);
      if (request !== this._forecastWeekRequest) return;
      const forecasts = /* @__PURE__ */ new Map(), actual = /* @__PURE__ */ new Map(), factor = this._factor(id);
      for (const p of this._series(data, [id])[0])
        if (p.t >= from.getTime() && p.t < today.getTime()) forecasts.set(zoneMidnight(p.t, zone).getTime(), p.v * factor);
      for (const source of pv)
        for (const row of statistics?.[source] ?? []) {
          const t = zoneMidnight(typeof row.start === "number" ? row.start : Date.parse(row.start), zone).getTime(), v = Number(row.change);
          if (Number.isFinite(v)) actual.set(t, (actual.get(t) ?? 0) + Math.max(0, v * this._factor(source)));
        }
      const week = { actual: 0, forecast: 0 };
      for (const [t, forecast] of forecasts)
        if (actual.has(t)) {
          week.actual += actual.get(t);
          week.forecast += forecast;
        }
      this._forecastWeek = week.forecast > 0 ? week : null;
      this._pvWeekAverage = actual.size ? [...actual.values()].reduce((a, b) => a + b, 0) / actual.size : null;
    } catch (e) {
      if (request !== this._forecastWeekRequest) return;
    }
    this._updateForecastTile();
  }
  _updateSoc() {
    if (!this._hass || !this._id("socDialog")?.open) return;
    const soc = this._num(this._socEntity);
    this._text("socNow", soc === null ? "—" : `${soc.toFixed(1)}%`);
  }
  async _loadSocHistory() {
    if (!this._hass) return;
    if (!this._socEntity) {
      this._text("socChartStatus", "Battery SOC not configured");
      return;
    }
    await this._dialogChart(
      "socChart",
      "socChartStatus",
      "No recorded battery history today",
      [this._socEntity],
      ([points]) => [{ points, color: "var(--c-battery)", name: "SOC", unit: "%" }],
      100
    );
  }
  async _loadPvHistory() {
    if (!this._hass) return;
    const strings = this._pv.map((pv, i) => ({ ...pv, color: PV_COLORS[i % PV_COLORS.length] })).filter((pv) => this._has(pv.power));
    const third = this._ent("third_party_pv_power");
    if (this._has(third) && this._hasThirdPartyPv()) strings.push({ name: "Third-party PV", power: third, color: "var(--pv-third)" });
    const ids = strings.map((pv) => pv.power);
    if (!ids.length) {
      this._text("pvChartStatus", "No PV power entities configured");
      return;
    }
    await this._dialogChart("pvChart", "pvChartStatus", "No recorded PV history today", ids, (series) => series.map((points, i) => {
      const factor = this._factor(ids[i]);
      return { points: points.map((p) => ({ t: p.t, v: p.v * factor })), color: strings[i].color, name: strings[i].name };
    }));
  }
  // Recorded states of [ids] from [start] (today's midnight in Home Assistant's time zone) until now.
  async _history(ids, start = zoneMidnight(Date.now(), this._zone), end = /* @__PURE__ */ new Date()) {
    const query = `history/period/${encodeURIComponent(start.toISOString())}?filter_entity_id=${encodeURIComponent(ids.join(","))}&end_time=${encodeURIComponent(end.toISOString())}&minimal_response&no_attributes`;
    return { start: start.getTime(), data: await this._hass.callApi("GET", query) };
  }
  // A dialog's chart of today's history and its status: [toSeries] turns each id's points into the chart's series.
  // With [hours], it shows the last [hours] hours instead; [fit] fits the value axis to the data.
  // [signed] draws values either side of 0.
  async _dialogChart(chart, status, empty, ids, toSeries, top, { hours, fit, signed = false } = {}) {
    const svg = this._id(chart), request = svg._request = (svg._request ?? 0) + 1;
    this._text(status, "Loading history…");
    try {
      const { start, data } = await this._history(ids, hours ? new Date(Date.now() - hours * 36e5) : void 0);
      if (request !== svg._request) return;
      const hasData = this._showChart(svg, toSeries(this._series(data, ids)), start, signed, top, hours ? { end: Date.now(), fit } : void 0);
      this._text(status, hasData ? hours ? `Last ${hours} hours` : "Midnight → now" : empty);
    } catch (e) {
      if (request !== svg._request) return;
      this._text(status, "Recorder history unavailable");
      svg.replaceChildren();
    }
  }
  _power(v) {
    return v === null ? "—" : formatPower(v);
  }
  _kwh(v) {
    return `${v.toLocaleString(void 0, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kWh`;
  }
  // Lifetime charged / discharged; discharged (V2G / V2H) is left out while it reads 0.
  _lifetime(charged, discharged) {
    return [charged === null ? "" : `Lifetime ↓ ${this._kwh(charged)}`, discharged === null || discharged === 0 ? "" : `↑ ${this._kwh(discharged)}`];
  }
  _energy(v) {
    return v === null ? "—" : `${v.toFixed(2)} kWh`;
  }
  // Positive power runs from the start of the flow's path to its end.
  _flow(id, power) {
    if (!this._flowStates) this._flowStates = {};
    this._flowStates[id] = { active: power !== null && Math.abs(power) >= 0.025, reverse: power !== null && power < 0, kw: power === null ? 0 : Math.abs(power) };
    this._applyFlowClass(id);
  }
  _applyFlowClass(id) {
    const group = this._id(id);
    if (!group) return;
    group.classList.toggle("active", !!this._flowStates[id].active);
    group.classList.toggle("moving", !matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  connectedCallback() {
    if (!this.root) return;
    if (!this._chartObserver) this._observeCharts();
    if (!this._flowFrame) this._startFlowAnimation();
    this._statTimer ??= setInterval(() => {
      if (this._view().current) this._loadView(true);
    }, 3e5);
    this._historyTimer ??= setInterval(() => {
      if (document.hidden) return;
      this._advanceChart();
      if ((this._shown.has("tiles") || this._shown.has("metrics")) && Date.now() - (this._forecastAt ?? 0) > 36e5) this._loadForecast();
    }, 3e4);
  }
  _startFlowAnimation() {
    if (this._flowFrame) cancelAnimationFrame(this._flowFrame);
    if (!this._shown.has("scene")) return;
    let previousFrame = null;
    const draw = (now) => {
      if (!this.isConnected) {
        this._flowFrame = null;
        return;
      }
      const dt = previousFrame === null ? 0 : Math.min(now - previousFrame, 100) / 1e3;
      previousFrame = now;
      const home = this._flowStates?.homeFlow, target = PULSE.speed[0] + PULSE.speed[1] * Math.sqrt(home?.active ? home.kw : 0);
      this._pulseSpeed = this._pulseSpeed === void 0 ? target : this._pulseSpeed + (target - this._pulseSpeed) * Math.min(1, dt * 2);
      const { cycle } = this._pulseCycle();
      this._pulseAt = ((this._pulseAt ?? 0) + this._pulseSpeed * dt) % cycle;
      for (const item of this._flowItems) {
        const state = this._flowStates?.[item.id];
        if (!state?.active || item.parent && !this._flowStates[item.parent.id]?.active) continue;
        if (!item.length) {
          item.length = item.wire.getTotalLength();
          this._addGlowFilter(item);
          if (item.parent) item.fork = this._forkDistance(item.parent, item);
        }
        const travelled = this._pulseAt - this._pulseStart(item.parent ?? item) - PULSE.length / 2 - (item.fork ?? 0);
        const centre = state.reverse ? item.length - travelled : travelled;
        const place = (el, dash) => {
          el.setAttribute("stroke-dasharray", `${dash} ${cycle - dash}`);
          el.setAttribute("stroke-dashoffset", `${dash / 2 - centre}`);
        };
        place(item.glow, PULSE.length * 0.6);
        item.comets.forEach((el, i) => place(el, PULSE.length * COMET_LAYERS[i]));
      }
      this._flowFrame = requestAnimationFrame(draw);
    };
    this._flowFrame = requestAnimationFrame(draw);
  }
  // The cycle, measured as the distance the pulses travel in it: the inverter's pulse crossing its line and the
  // gateway ([toGateway]) and then running on into HOME. Both are fixed by the scene's geometry.
  _pulseCycle() {
    if (!this._cycle) {
      const wire = (id) => this._flowItems.find((item) => item.id === id).wire;
      const inverter = wire("inverterFlow"), home = wire("homeFlow");
      const exit = inverter.getPointAtLength(inverter.getTotalLength()), entry = home.getPointAtLength(0);
      const toGateway = inverter.getTotalLength() + Math.hypot(entry.x - exit.x, entry.y - exit.y);
      this._cycle = { toGateway, cycle: toGateway + home.getTotalLength() + PULSE.length };
    }
    return this._cycle;
  }
  // How far into the cycle a line's pulse starts: the inverter's pulse and the lines into the gateway start the
  // cycle, lines out of the gateway start as the inverter's pulse comes out of the gateway, and the solar pulse is
  // halfway into the inverter as the cycle starts.
  _pulseStart(item) {
    const { toGateway, cycle } = this._pulseCycle();
    if (item.id === "solarFlow") {
      item.length ||= item.wire.getTotalLength();
      return cycle - item.length - PULSE.length / 2;
    }
    const end = GATEWAY_ENDS[item.id];
    return end && end === "start" !== !!this._flowStates[item.id].reverse ? toGateway : 0;
  }
  // The blur region is fixed in scene units because a level or upright path has no area to scale from.
  _addGlowFilter(item) {
    const ns2 = "http://www.w3.org/2000/svg", pad = 24, box = item.wire.getBBox();
    const filter = document.createElementNS(ns2, "filter");
    filter.id = `glow-${item.id}`;
    for (const [name, value] of Object.entries({ filterUnits: "userSpaceOnUse", x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad }))
      filter.setAttribute(name, value);
    filter.innerHTML = '<feGaussianBlur stdDeviation="3"/>';
    this.root.querySelector("defs").append(filter);
    item.glow.setAttribute("filter", `url(#${filter.id})`);
  }
  // Distance along the parent's path to the point where the branch starts.
  _forkDistance(parent, branch) {
    const start = branch.wire.getPointAtLength(0);
    let nearest = 0, best = Infinity;
    for (let at = 0; at <= parent.length; at += 0.5) {
      const point = parent.wire.getPointAtLength(at);
      const distance2 = Math.hypot(point.x - start.x, point.y - start.y);
      if (distance2 < best) {
        best = distance2;
        nearest = at;
      }
    }
    return nearest;
  }
  disconnectedCallback() {
    if (this._chartObserver) {
      this._chartObserver.disconnect();
      this._chartObserver = null;
    }
    if (this._flowFrame) cancelAnimationFrame(this._flowFrame);
    this._flowFrame = null;
    clearInterval(this._statTimer);
    this._statTimer = null;
    clearInterval(this._historyTimer);
    this._historyTimer = null;
  }
  _update() {
    if (!this._hass)
      return;
    this._socEntity = this._ent("battery_soc");
    if (this._shown.has("scene")) this._updateReadings();
    if (this._shown.has("metrics")) {
      this._id("legendEVAC").hidden = !this._has(this._ent("ac_charger_power"));
      this._id("legendEVDC").hidden = !this._has(this._ent("dc_charger_power"));
    }
    if (this._shown.has("tiles")) this._updateDaily();
    if (this._shown.has("battery") && this.config.battery_present) this._updateBattery();
    this._updateSoc();
    this._updateEnergy();
  }
  // The scene's readings and flows.
  _updateReadings() {
    const n = (x) => this._num(x), e = (key) => this._ent(key), kw = (key) => this._scaled(this._ent(key)), pv = kw("pv_power"), home = this._homePower();
    const batRaw = this.config.battery_present ? kw("battery_power") : 0, bat = batRaw === null ? null : batRaw * this._batterySign();
    const soc = n(this._socEntity);
    const imp = kw("grid_import_power"), exp = kw("grid_export_power");
    const ac = kw("ac_charger_power"), dc = kw("dc_charger_power");
    const hasAc = this._has(e("ac_charger_power")), hasDc = this._has(e("dc_charger_power"));
    this._id("dcGear").hidden = !this._has(e("dc_charger_limit"));
    this._id("acNode").hidden = !hasAc;
    this._id("dcNode").hidden = !hasDc;
    this._chargers = { ac: hasAc, dc: hasDc };
    const reads = (key) => this._hass.states[e(key)]?.state?.toLowerCase(), charging = (key) => ["on", "charging", "true"].includes(reads(key)) || Number(reads(key)) > 0, forced = (key) => {
      const shown = this.config[key], sensor = typeof shown === "string" && shown !== "auto" ? this._hass.states[shown]?.state : void 0;
      return typeof shown === "boolean" ? shown : sensor === "on" || sensor === "off" ? sensor === "on" : void 0;
    }, acCar = AC_CONNECTED.has(reads("ac_charger_state")) || ac > 0.025, dcCar = DC_CONNECTED.has(dcStateKey(reads("dc_charger_state"))) || Math.abs(dc ?? 0) > 0.025 || n(e("dc_charger_vehicle_soc")) > 0, { garage } = this.config, double = garage === "double" || garage === "auto" && hasAc && hasDc;
    this._doubleGarage = double;
    this._carWanted = [
      forced("car_shown") ?? (acCar || !double && dcCar || charging("car_charging")),
      double && (forced("car_shown_2") ?? (dcCar || charging("car_charging_2")))
    ];
    this._showCars();
    const grid = imp !== null && imp > 0 ? imp : exp !== null && exp > 0 ? -exp : imp ?? (exp === null ? null : -exp);
    this._text("pv", this._power(pv));
    this._text("home", this._power(home));
    if (this.config.battery_present) {
      this._text("battery", this._power(bat));
      this._text("soc", soc === null ? "—" : `${soc.toFixed(1)}%`);
      const battStatus = bat === null ? "" : bat > 0.025 ? "Charging" : bat < -0.025 ? "Discharging" : "Idle", remaining = this._batteryRemaining(bat, soc, home);
      this._learnOverhead(pv, imp, exp, bat, ac, dc, home);
      this._text("battStatus", remaining ? `${battStatus} (remaining time: ${remaining})` : battStatus);
    }
    this._text("grid", this._power(grid));
    this._text("gridStatus", grid === null ? "" : grid > 0.025 ? "Importing" : grid < -0.025 ? "Exporting" : "Idle");
    const phases = this._gridPhases();
    this._id("gridButton").disabled = !phases;
    this._id("gridMore").hidden = !phases;
    const loads = this._homeLoads().length;
    this._id("homeButton").disabled = !loads;
    this._id("homeMore").hidden = !loads;
    this._text("gridLabel", this.config.show_grid_voltage ? this._gridLabel(phases) : "");
    const phase = this._hass.states[e("phase_mode")]?.state;
    this._text("phaseMode", !this.config.show_phase_mode ? "" : phase === "on" ? "Power Per Phase Mode" : phase === "off" ? "Total Power Mode" : "");
    const acTotal = kw("ac_charger_total_energy");
    this._text("acTotal", !this.config.show_lifetime || acTotal === null ? "" : `${this._kwh(acTotal)} consumed`);
    this._parts("dcLifetime", !this.config.show_lifetime ? [] : this._lifetime(kw("dc_charger_lifetime_charged_energy"), kw("dc_charger_lifetime_discharged_energy")));
    this._text("ac", this._power(ac));
    this._text("dc", this._power(dc));
    const carEntity = e("ac_charger_vehicle_soc") ?? (this.config.entities?.ac_charger_vehicle_soc === void 0 ? this.config.ac_charger_soc : null), rangeEntity = e("ac_charger_vehicle_range") ?? (this.config.entities?.ac_charger_vehicle_range === void 0 ? this.config.ac_charger_range : null);
    const car = carEntity ? n(carEntity) : null, range = rangeEntity ? n(rangeEntity) : null, dcsoc = n(e("dc_charger_vehicle_soc"));
    const acEntity = this._hass.states[e("ac_charger_state")], acRaw = acEntity?.state, acLabel = acEntity && this._hass.formatEntityState ? this._hass.formatEntityState(acEntity) : acRaw, acState = acRaw && !["unknown", "unavailable"].includes(acRaw) ? acLabel && acLabel !== acRaw ? acLabel : acRaw.split("-")[0] : "";
    const carText = !carEntity ? "" : car === null ? "Vehicle SOC unavailable" : `${car.toFixed(0)}%${range === null ? "" : ` · ${range.toFixed(0)} km`}`;
    this._parts("acSoc", [acState, carText]);
    const dcState = dc === null ? "" : dc > 0.025 ? "Charging" : dc < -0.025 ? "Discharging" : "";
    const dcSocText = dcsoc === null || dcsoc === 0 && !dcState ? "" : `Vehicle SOC ${dcsoc.toFixed(0)}%`;
    this._parts("dcSoc", [dcState, dcSocText]);
    const inverter = pv !== null && bat !== null ? pv - bat - (dc ?? 0) : home !== null && grid !== null ? home - grid : null;
    this._flow("solarFlow", pv);
    this._flow("solarLink", pv);
    this._flow("inverterFlow", inverter);
    this._flow("batteryFlow", bat);
    this._flow("homeFlow", home);
    this._flow("gridFlow", grid === null ? null : -grid);
    this._flow("acFlow", ac);
    const carPlugged = this._hass.states[this.config.car_plugged_entity]?.state === "on";
    const carFlowPreview = this.config.car_flow_preview === true && this.config.car_shown === true;
    this._flow("carChargeFlow", carChargingFlowPower(carPlugged, !!this._carWanted?.[0], ac, carFlowPreview));
    this._updatePv();
    this._updateGrid();
    this._updateHome();
    this._text("stamp", (/* @__PURE__ */ new Date()).toLocaleTimeString([], { timeZone: this._zone }));
  }
  // The Battery level panel.
  _updateBattery() {
    const soc = this._num(this._socEntity), cap = this._scaled(this._ent("battery_capacity"));
    this._id("socLevel").dataset.entity = this._socEntity ?? "";
    this._text("socLarge", soc === null ? "—" : `${soc.toFixed(1)}%`);
    this._id("socFill").style.width = `${Math.min(100, Math.max(0, soc ?? 0))}%`;
    this._text("capacityText", cap === null ? "" : `${((soc ?? 0) * cap / 100).toFixed(1)} of ${cap.toFixed(1)} kWh`);
  }
  // Today's sunrise and sunset, for the scene's day and night; the chart shows those of the day it shows.
  _updateSunTimes() {
    this._sunTimes = this._sunFor(/* @__PURE__ */ new Date());
    if (!this._id("sunTimes")) return;
    const view = this._view(), sun = view.live ? this._sunTimes : this._sunFor(view.start);
    this._id("sunTimes").style.display = view.range === "Day" ? "" : "none";
    const fmt = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: this._zone });
    this._text("sunrise", `Sunrise ${sun ? fmt(sun.rise) : "—"}`);
    this._text("sunset", `Sunset ${sun ? fmt(sun.set) : "—"}`);
  }
  // Sunrise and sunset on [date]'s day from Home Assistant's location, null without one or in polar day or night.
  // (sun.sun's next_rising / next_setting move to tomorrow once today's have passed.)
  _sunFor(date) {
    const lat = Number(this._hass?.config?.latitude);
    const lon = Number(this._hass?.config?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    const day = zoneParts(date, this._zone);
    const noon = zoneDate(this._zone, day.y, day.m, day.d, 12);
    const rad = Math.PI / 180, dayMs = 864e5, J1970 = 2440588, J2000 = 2451545;
    const toJulian = (d2) => d2.valueOf() / dayMs - 0.5 + J1970;
    const fromJulian = (j) => new Date((j + 0.5 - J1970) * dayMs);
    const lw = -lon * rad, phi = lat * rad;
    const d = toJulian(noon) - J2000;
    const n = Math.round(d - 9e-4 - lw / (2 * Math.PI));
    const ds = 9e-4 + lw / (2 * Math.PI) + n;
    const M = rad * (357.5291 + 0.98560028 * ds);
    const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 3e-4 * Math.sin(3 * M));
    const L = M + C + rad * 102.9372 + Math.PI;
    const dec = Math.asin(Math.sin(L) * Math.sin(rad * 23.4397));
    const Jnoon = J2000 + ds + 53e-4 * Math.sin(M) - 69e-4 * Math.sin(2 * L);
    const cosH = (Math.sin(-0.833 * rad) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
    if (cosH < -1 || cosH > 1) return null;
    const h = Math.acos(cosH);
    const Jset = J2000 + (9e-4 + (h + lw) / (2 * Math.PI) + n) + 53e-4 * Math.sin(M) - 69e-4 * Math.sin(2 * L);
    const Jrise = Jnoon - (Jset - Jnoon);
    return { rise: fromJulian(Jrise).getTime(), set: fromJulian(Jset).getTime() };
  }
  _wireStatistics() {
    if (this._stat?.period !== this.config.period) this._stat = { range: PERIODS[this.config.period], date: /* @__PURE__ */ new Date(), selection: null, flows: null, period: this.config.period };
    const stat = this._stat;
    if (!this._id("statRange")) return;
    this._id("statRange").value = stat.range;
    this._id("statRange").addEventListener("change", (event) => {
      Object.assign(stat, { range: event.target.value, date: /* @__PURE__ */ new Date(), selection: null });
      this._loadView();
    });
    const step = (direction) => {
      Object.assign(stat, { date: statStep(stat.range, stat.date, direction, this._zone), selection: null });
      this._loadView();
    };
    this._id("statPrev").addEventListener("click", () => step(-1));
    this._id("statNext").addEventListener("click", () => step(1));
    const chart = this._id("statChart");
    if (!chart) return this._statControls();
    const choose = (target) => {
      const node = target.closest?.("[data-side]");
      if (!node) return;
      const { side } = node.dataset, index = Number(node.dataset.index);
      stat.selection = stat.selection?.side === side && stat.selection.index === index ? null : { side, index };
      this._drawStat();
    };
    chart.addEventListener("click", (event) => choose(event.target));
    chart.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      choose(event.target);
    });
    chart._redraw = () => this._drawStat();
    this._id("statCopy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(`${this._statJson}
${this._id("statDebug").textContent}`);
        this._text("statCopied", "Copied");
      } catch (error) {
        this._text("statCopied", "Copy failed: use Download");
      }
    });
    this._statControls();
    this._drawStat();
  }
  // The view chosen in the header, which everything but the scene and the battery level follows: [range] and the window
  // [start, end) containing [date]; [current] when it holds now, [live] for today's Day, read from the sensors.
  _view() {
    const { range, date } = this._stat ?? { range: "Day", date: /* @__PURE__ */ new Date() }, [start, end] = statWindow(range, date, this._zone);
    const now = Date.now(), current = start.getTime() <= now && now < end.getTime();
    return { range, date, start, end, current, live: range === "Day" && current, key: `${range} ${start.getTime()}` };
  }
  // Loads what the view shows; [refresh] is the periodic reload of a current view, which leaves live parts alone.
  _loadView(refresh = false) {
    const view = this._view();
    if (this._stat) this._stat.follow = view.current;
    const shown = (part) => this._shown.has(part);
    if (!refresh) this._blankCharts();
    this._statControls();
    if (shown("sankey")) this._loadStatistics();
    if (shown("metrics") || shown("sankey") || shown("tiles") && !view.live) this._loadGaps();
    if (refresh && view.live) return;
    if (shown("tiles")) this._loadTiles(refresh);
    if (!shown("metrics")) return;
    if (view.range === "Day") {
      if (!refresh || !view.live) this._loadHistory();
    } else this._loadBars();
    this._updateSunTimes();
  }
  // A new view blanks the charts, keeping their size, with a busy mark until its data arrives.
  _blankCharts() {
    const chart = this._id("chart"), stat = this._id("statChart");
    this._chartLive = null;
    if (this._stat) this._stat.flows = null;
    if (chart) {
      this._hideHover(chart, this._id("chartTip"));
      chart.replaceChildren();
      chart._redraw = chart._chart = null;
      this._text("chartStatus", "Loading…");
      this._id("chartBusy").hidden = false;
    }
    if (stat) {
      stat.replaceChildren();
      this._id("statSummary").hidden = true;
      this._id("statCards").replaceChildren();
      this._id("statBusy").hidden = false;
    }
  }
  // Gaps in the recording: the hours (Day, Week, Month) or days (Year, Lifetime) of the view in which a counter the
  // card reads has no recorder statistics, up to the last complete one. The tiles' counters are checked from the day the
  // card's first statistics start, so a counter added later shows the time it missed; the others (chargers, EVDC,
  // third-party PV) from their own first day. [_gaps] holds the merged ranges, each with the ids it affects.
  async _loadGaps() {
    const view = this._view(), zone = this._zone;
    if (!this._hass || typeof this._hass.callWS !== "function") return;
    const tiles = DAILY_TILES.map(([, key, , third, statKey, statThird]) => this._tileSources(key, third, statKey, statThird).ids);
    const core = new Set(tiles.map((ids) => ids[0]).filter(Boolean)), daily = DAILY_TILES.map(([, key]) => this._ent(key)).filter((id) => id && this._has(id));
    const checked = [.../* @__PURE__ */ new Set([...tiles.flat(), ...this._statIds().ids])], all = [.../* @__PURE__ */ new Set([...checked, ...daily])];
    if (!checked.length) return;
    try {
      const signature = all.join(",");
      if (this._firsts?.signature !== signature) {
        const months = await this._statistics(all, new Date(Date.UTC(2015, 0, 1)), /* @__PURE__ */ new Date(), "month", ["change"]);
        const firstMonth = Object.values(months).map((rows) => rows[0]?.start).filter((t) => t !== void 0).map((t) => typeof t === "number" ? t : Date.parse(t));
        const firsts2 = /* @__PURE__ */ new Map();
        if (firstMonth.length) {
          const from = new Date(Math.min(...firstMonth)), last = zoneParts(Math.max(...firstMonth), zone);
          const days = await this._statistics(all, from, zoneDate(zone, last.y, last.m + 1, 1), "day", ["change"]);
          for (const id of all) {
            const t = days[id]?.[0]?.start;
            if (t !== void 0) firsts2.set(id, typeof t === "number" ? t : Date.parse(t));
          }
        }
        this._firsts = { signature, firsts: firsts2 };
      }
      const { firsts } = this._firsts, origin = Math.min(...[...core, ...daily].map((id) => firsts.get(id) ?? Infinity));
      const hourly = !["Year", "Lifetime"].includes(view.range), now = Date.now();
      const end = Math.min(view.end.getTime(), hourly ? now - 54e5 : zoneMidnight(now, zone).getTime());
      const ranges = [];
      if (end > view.start.getTime() && Number.isFinite(origin)) {
        const rows = await this._statistics(checked, view.start, new Date(end), hourly ? "hour" : "day", ["change"]);
        const startOf = (row) => typeof row.start === "number" ? row.start : Date.parse(row.start);
        for (const id of checked) {
          const from = Math.max(view.start.getTime(), core.has(id) ? origin : firsts.get(id) ?? Infinity), have = new Set((rows[id] ?? []).map(startOf));
          const next = hourly ? (t2) => t2 + 36e5 : (t2) => {
            const p = zoneParts(t2, zone);
            return zoneDate(zone, p.y, p.m, p.d + 1).getTime();
          };
          let t = hourly ? Math.ceil(from / 36e5) * 36e5 : zoneMidnight(from, zone).getTime();
          if (!hourly && t < from) t = next(t);
          for (; t < end; t = next(t)) if (!have.has(t)) ranges.push({ start: t, end: next(t), ids: /* @__PURE__ */ new Set([id]) });
        }
      }
      ranges.sort((a, b) => a.start - b.start);
      const merged = [];
      for (const range of ranges) {
        const last = merged[merged.length - 1];
        if (last && range.start <= last.end) {
          last.end = Math.max(last.end, range.end);
          range.ids.forEach((id) => last.ids.add(id));
        } else merged.push({ ...range, ids: new Set(range.ids) });
      }
      if (view.key !== this._view().key) return;
      this._gaps = { key: view.key, ranges: merged, hourly };
    } catch (e) {
      if (view.key !== this._view().key) return;
      this._gaps = { key: view.key, ranges: [], hourly: true };
    }
    this._updateDaily();
    this._markStatGap();
    this._id("chart")?._redraw?.();
  }
  // The current view's gaps within [start, end), for [ids] when given.
  _gapsIn(start, end, ids) {
    const gaps = this._gaps?.key === this._view().key ? this._gaps : null;
    return (gaps?.ranges ?? []).filter((r) => r.start < end && r.end > start && (!ids || ids.some((id) => r.ids.has(id))));
  }
  // "1 Feb – 9 Feb 2026 (9 days)", "6 Nov 03:00 – 05:00 (2 h)".
  _gapText(ranges) {
    const zone = this._zone, hourly = this._gaps?.hourly;
    const day = (t) => new Date(t).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric", timeZone: zone });
    const time = (t) => zoneMidnight(t, zone).getTime() === t ? "midnight" : new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: zone });
    const parts = ranges.slice(0, 4).map((r) => {
      const hours = Math.round((r.end - r.start) / 36e5), length = hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`;
      if (!hourly) return `${day(r.start)}${hours > 24 ? ` – ${day(r.end - 1)}` : ""} (${length})`;
      return day(r.start) === day(r.end - 1) ? `${day(r.start)} ${time(r.start)} – ${time(r.end)} (${length})` : `${day(r.start)} ${time(r.start)} – ${day(r.end - 1)} ${time(r.end)} (${length})`;
    });
    return parts.join(", ") + (ranges.length > 4 ? ` and ${ranges.length - 4} more` : "");
  }
  _gapNote(what, ranges) {
    return `${what}: Home Assistant has no data recorded for ${this._gapText(ranges)}. Energy from that time is missing here, or, if the inverter kept counting, counted when recording resumed.`;
  }
  _markStatGap() {
    const view = this._view(), mark = this._id("statGap");
    if (!mark) return;
    const ranges = this._gapsIn(view.start.getTime(), view.end.getTime(), this._statIds().ids);
    mark.hidden = !ranges.length;
    mark.dataset.note = ranges.length ? this._gapNote("Energy statistics", ranges) : "";
  }
  _showNote(anchor) {
    const note = this._id("gapNote"), rect = anchor.getBoundingClientRect();
    note.textContent = anchor.dataset.note ?? "";
    note.hidden = !note.textContent;
    note.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - 280))}px`;
    note.style.top = `${rect.bottom + 6}px`;
  }
  // The ids a tile reads for a view other than today's Day: its lifetime counter, else its daily sensor.
  _tileSources(key, third, statKey, statThird) {
    const sources = (k, t) => {
      const own = this._ent(k);
      return own && this._has(own) ? (t ? this._pvSources(k, t, true) : [own]).filter((id) => this._has(id)) : [];
    };
    const lifetime = sources(statKey, statThird);
    return lifetime.length ? { ids: lifetime } : { ids: sources(key, third), daily: true };
  }
  _updateDaily() {
    const view = this._view(), tiles = this._tiles?.key === view.key ? this._tiles : null;
    for (const [el, key, , third] of DAILY_TILES) {
      const id = this._ent(key), tile = this._id(el)?.closest(".stat");
      if (!this._id(`${el}Gap`)) continue;
      if (!tile) continue;
      tile.hidden = !id;
      if (!id) continue;
      this._text(el, this._energy(view.live ? this._tileLive(key, third) : tiles?.values?.get(el) ?? null));
      tile.dataset.entity = id;
      const [, , label, , statKey, statThird] = DAILY_TILES.find(([found]) => found === el), mark = this._id(`${el}Gap`);
      const ranges = view.live ? [] : this._gapsIn(view.start.getTime(), view.end.getTime(), this._tileSources(key, third, statKey, statThird).ids);
      mark.hidden = !ranges.length;
      mark.dataset.note = ranges.length ? this._gapNote(label, ranges) : "";
    }
    this._updateForecastTile();
  }
  _tileLive(key, third) {
    return third ? this._pvTotal(key, third) : this._scaled(this._ent(key));
  }
  // A view other than today's Day: each tile's lifetime counter's recorder statistics over the view, as the energy
  // metrics and the energy statistics read them, so the three agree; a counter keeps counting through a gap in the
  // recording, which a daily sensor loses. Without the counter, the daily sensor's statistics up to today, plus its
  // reading when the view holds today. The solar total adds the third-party inverter's, as today's does. A past day
  // also has its solar forecast, the last state its entity recorded that day.
  async _loadTiles(refresh = false) {
    const view = this._view(), zone = this._zone;
    if (view.live || !this._hass) return this._updateDaily();
    const tiles = this._tiles = refresh && this._tiles?.key === view.key ? this._tiles : { key: view.key };
    this._updateDaily();
    const end = view.current ? /* @__PURE__ */ new Date() : view.end, midnight = new Date(Math.min(view.end.getTime(), zoneMidnight(Date.now(), zone).getTime()));
    const period = view.range === "Day" ? "hour" : DAILY_BARS.has(view.range) ? "day" : "month", forecastId = this._ent("solar_forecast_today");
    const list2 = DAILY_TILES.map(([el, key, , third, statKey, statThird]) => ({ el, key, third, ...this._tileSources(key, third, statKey, statThird) }));
    const ids = (daily) => [...new Set(list2.filter((tile) => !!tile.daily === daily).flatMap((tile) => tile.ids))];
    try {
      const [lifetime, daily, history] = await Promise.all([
        ids(false).length ? this._statistics(ids(false), view.start, end, period, ["change"]) : {},
        ids(true).length && midnight > view.start ? this._statistics(ids(true), view.start, midnight, period, ["change"]) : {},
        view.range === "Day" && forecastId && this._has(forecastId) ? this._history([forecastId], view.start, view.end) : null
      ]);
      if (tiles !== this._tiles) return;
      const change = (statistics, id) => statistics?.[id]?.length ? statistics[id].reduce((sum, row) => sum + Math.max(0, Number(row.change) || 0), 0) * this._factor(id) : null;
      tiles.values = new Map(list2.map((tile) => {
        const [own, ...rest] = tile.ids.map((id) => change(tile.daily ? daily : lifetime, id));
        const recorded = own === null || own === void 0 ? null : rest.reduce((sum, v) => sum + (v ?? 0), own);
        const today = tile.daily && view.current ? this._tileLive(tile.key, tile.third) : null;
        return [tile.el, recorded === null && today === null ? null : (recorded ?? 0) + (today ?? 0)];
      }));
      const points = history ? this._series(history.data, [forecastId])[0].filter((p) => p.t < view.end.getTime()) : [];
      tiles.forecast = points.length ? points[points.length - 1].v * this._factor(forecastId) : null;
    } catch (e) {
      if (tiles !== this._tiles) return;
      Object.assign(tiles, { values: /* @__PURE__ */ new Map(), forecast: null });
    }
    this._updateDaily();
  }
  // The period's date format: date_format, else the order set in Home Assistant's profile (Date format) with its
  // language's separator, else ISO. The profile's default (Language) and System leave ISO.
  _dateFormat() {
    const { date_format: format } = this.config, match = DATE_FORMAT.exec(format);
    const fields = match && [match[1], match[3], match[4]];
    if (match) return { order: fields.map((field) => field[0]).join(""), sep: match[2], short: fields.includes("YY") };
    const { date_format: order, language } = this._hass?.locale ?? {};
    if (!["DMY", "MDY", "YMD"].includes(order)) return { order: "YMD", sep: "-" };
    let sep = "/";
    try {
      sep = new Intl.DateTimeFormat(language, { day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(/* @__PURE__ */ new Date()).find((part) => part.type === "literal")?.value.trim() || "/";
    } catch {
    }
    return { order, sep };
  }
  _statControls() {
    if (!this._stat || !this._id("statDate")) return;
    const { range, date } = this._stat, lifetime = range === "Lifetime";
    const label = this._id("statDate"), text3 = statLabel(range, date, this._zone, this._dateFormat());
    if (label.textContent !== text3) label.replaceChildren(...text3.split(" – ").flatMap((part, i) => [...i ? [" – "] : [], Object.assign(document.createElement("span"), { textContent: part })]));
    this._id("statPrev").disabled = lifetime;
    this._id("statNext").disabled = lifetime || statWindow(range, statStep(range, date, 1, this._zone), this._zone)[0] > /* @__PURE__ */ new Date();
  }
  // Recorder statistics of [ids] by [period], keeping the rows that start in [start, end): Home Assistant also returns
  // the period that starts at [end] (a day's request ending at midnight gets today's row so far).
  async _statistics(ids, start, end, period, types) {
    const result = await this._hass.callWS({ type: "recorder/statistics_during_period", start_time: start.toISOString(), end_time: end.toISOString(), statistic_ids: ids, period, types });
    const at = (row) => typeof row.start === "number" ? row.start : Date.parse(row.start), from = start.getTime(), to = end.getTime();
    return Object.fromEntries(Object.entries(result ?? {}).map(([id, rows]) => [id, (rows ?? []).filter((row) => at(row) >= from && at(row) < to)]));
  }
  // The lifetime counters of each source and consumer: a list of ids, null without a counter, or 'residual' for the
  // load, which has no sensor: it is what the sources supply beyond the other consumers.
  _statIds() {
    const pick = (defs) => defs.map((def) => {
      if (!def.key) return "residual";
      const ids = def.third ? this._pvSources(def.key, def.third, true) : [this._ent(def.key)];
      return this._has(ids[0]) ? [...new Set(ids.filter((id) => this._has(id)))] : null;
    });
    const sourceIds = pick(STAT_SOURCES), sinkIds = pick(STAT_SINKS);
    return { sourceIds, sinkIds, ids: [...new Set([...sourceIds, ...sinkIds].filter((found) => Array.isArray(found)).flat())] };
  }
  // Energy metrics for a range longer than a day: each day's (Week, Month), month's (Year) or year's (Lifetime) energy
  // from the lifetime counters' statistics, supplied stacked above 0 and consumed below, as in Sigenergy's app.
  async _loadBars() {
    if (!this._hass) return;
    const view = this._view(), zone = this._zone, request = this._barsRequest = (this._barsRequest ?? 0) + 1;
    this._historyRequest = (this._historyRequest ?? 0) + 1;
    this._chartLive = null;
    this._text("chartTitle", this._solo ? "Energy metrics" : `Energy metrics · ${statLabel(view.range, view.date, zone, this._dateFormat())}`);
    this._id("legendPower").hidden = true;
    const svg = this._id("chart"), legend = this._id("legendBars");
    legend.hidden = false;
    const { sourceIds, sinkIds, ids } = this._statIds();
    const show = (status, slots = [], series = []) => {
      this._text("chartStatus", status);
      const items = series.filter((s) => slots.some((slot) => slot.values[s.index] > 5e-3 || slot.forecast?.[s.index] > 5e-3)).map((s) => {
        const item = document.createElement("span"), dot = Object.assign(document.createElement("i"), { className: "dot" });
        dot.style.background = s.color;
        item.append(dot, s.name);
        return item;
      });
      if (slots.some((slot) => slot.forecast)) {
        const item = document.createElement("span");
        item.append(Object.assign(document.createElement("i"), { className: "dash" }), "Forecast");
        items.push(item);
      }
      legend.replaceChildren(...items);
      this._hideHover(svg, this._id("chartTip"));
      this._id("chartBusy").hidden = true;
      svg._redraw = () => this._plotBars(svg, slots, series);
      svg._redraw();
    };
    if (!ids.length || typeof this._hass.callWS !== "function") return show("No energy statistics sensors");
    this._text("chartStatus", "Loading…");
    const daily = DAILY_BARS.has(view.range), slotOf = daily ? (t) => zoneMidnight(t, zone) : {
      Year: (t) => {
        const p = zoneParts(t, zone);
        return zoneDate(zone, p.y, p.m, 1);
      },
      Lifetime: (t) => zoneDate(zone, zoneParts(t, zone).y, 0, 1)
    }[view.range];
    try {
      const end = view.current ? /* @__PURE__ */ new Date() : view.end;
      const result = await this._statistics(ids, view.start, end, daily ? "day" : "month", ["change"]);
      if (request !== this._barsRequest) return;
      const buckets = /* @__PURE__ */ new Map();
      for (const id of ids) {
        const factor = this._factor(id);
        for (const row of result[id] ?? []) {
          const t = slotOf(typeof row.start === "number" ? row.start : Date.parse(row.start)).getTime();
          if (!buckets.has(t)) buckets.set(t, {});
          const values = buckets.get(t);
          values[id] = (values[id] ?? 0) + Math.max(0, Number(row.change) * factor || 0);
        }
      }
      const starts = [], first = buckets.size ? Math.min(...buckets.keys()) : null, step = daily ? [0, 0, 1] : { Year: [0, 1, 0], Lifetime: [1, 0, 0] }[view.range];
      for (let t = view.range === "Lifetime" ? first : view.start.getTime(); t !== null && t < view.end.getTime() && starts.length < 400; ) {
        starts.push(t);
        const p = zoneParts(t, zone);
        t = zoneDate(zone, p.y + step[0], p.m + step[1], (daily ? p.d : 1) + step[2]).getTime();
      }
      const load = STAT_SINKS.findIndex((def) => !def.key);
      const slots = starts.map((t) => {
        const values = buckets.get(t) ?? {}, read = (found) => Array.isArray(found) ? found.reduce((sum, id) => sum + (values[id] ?? 0), 0) : 0;
        const sources = sourceIds.map(read), sinks = sinkIds.map(read);
        sinks[load] = buckets.has(t) ? Math.max(0, sources.reduce((a, b) => a + b, 0) - sinks.reduce((a, b, j) => a + (j === load ? 0 : b), 0)) : 0;
        const p = zoneParts(t, zone), day = new Date(t);
        return {
          t,
          end: starts[starts.indexOf(t) + 1] ?? view.end.getTime(),
          values: BAR_SERIES.map((s) => (s.source ? sources : sinks)[s.at]),
          label: view.range === "Lifetime" ? String(p.y) : view.range === "Year" ? day.toLocaleDateString([], { month: "short", timeZone: zone }) : String(p.d).padStart(2, "0"),
          title: view.range === "Lifetime" ? String(p.y) : view.range === "Year" ? day.toLocaleDateString([], { month: "long", year: "numeric", timeZone: zone }) : day.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", timeZone: zone })
        };
      });
      const forecast = this._energyForecast, todayStart = zoneMidnight(Date.now(), zone).getTime(), solarAt = 0, loadAt = BAR_SERIES.findIndex((s) => s.name === "Load");
      if (forecast && view.current && daily)
        for (const slot of slots) {
          const pair = slot.t === todayStart ? forecast.today : slot.t > todayStart && forecast.days.has(slot.t) ? [forecast.days.get(slot.t), forecast.load] : null;
          if (pair) slot.forecast = { [solarAt]: pair[0] ?? 0, [loadAt]: pair[1] ?? 0 };
        }
      const series = BAR_SERIES.map((s, index) => ({ ...s, index })).filter((s) => (s.source ? sourceIds : sinkIds)[s.at]);
      show(buckets.size ? `${daily ? "Daily" : { Year: "Monthly", Lifetime: "Yearly" }[view.range]} energy (kWh)` : "No recorded energy in this range", slots, series);
    } catch (error) {
      if (request !== this._barsRequest) return;
      show("Statistics unavailable");
    }
  }
  // The energy bars: one stack per slot, supplied above 0 and consumed below, on an axis rounded as the power chart's.
  _plotBars(svg, slots, series) {
    const width = Math.max(240, svg.clientWidth || 900), height = 170, ns2 = "http://www.w3.org/2000/svg";
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.replaceChildren();
    const add = (tag, attrs, text3, parent = svg) => {
      const el = document.createElementNS(ns2, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      if (text3 !== void 0) el.textContent = text3;
      parent.append(el);
      return el;
    };
    const up = series.filter((s) => s.source), down = series.filter((s) => !s.source);
    const total = (slot, list2) => list2.reduce((sum, s) => sum + slot.values[s.index] + (slot.forecast?.[s.index] ?? 0), 0);
    const peak = Math.max(1, ...slots.flatMap((slot) => [total(slot, up), total(slot, down)])), step = 10 ** Math.floor(Math.log10(peak)) / 2;
    const max = Math.ceil(peak / step - 1e-9) * step, left = 38, right = width - 12, y = (v) => 78 - 65 * v / max;
    const cursor = add("rect", { display: "none", fill: "var(--grid)", opacity: 0.35, rx: 3 });
    for (const v of [-max, 0, max]) {
      add("line", { x1: left, y1: y(v), x2: right, y2: y(v), stroke: "var(--grid)", "stroke-dasharray": "3 5" });
      add("text", { x: 2, y: y(v) + 4, fill: "var(--axis)", "font-size": 10 }, v.toFixed(max < 10 && v % 1 ? 1 : 0));
    }
    const slotWidth = (right - left) / Math.max(1, slots.length), barWidth = Math.min(28, slotWidth * 0.62);
    const every = [1, 2, 5, 10, 20, 50].find((n) => slotWidth * n >= 26) ?? 100;
    slots.forEach((slot, i) => {
      const cx = left + slotWidth * (i + 0.5);
      for (const [list2, sign] of [[up, 1], [down, -1]]) {
        let base = 0;
        for (const forecast of [false, true])
          for (const s of list2) {
            const v = forecast ? slot.forecast?.[s.index] : slot.values[s.index];
            if (!(v > 5e-3)) continue;
            const a = y(sign * base), b = y(sign * (base + v));
            add("rect", {
              x: (cx - barWidth / 2).toFixed(1),
              y: Math.min(a, b).toFixed(1),
              width: barWidth.toFixed(1),
              height: Math.max(0.5, Math.abs(b - a)).toFixed(1),
              fill: s.color,
              ...forecast ? { "fill-opacity": 0.18, stroke: s.color, "stroke-width": 1.2, "stroke-dasharray": "3 2" } : {}
            });
            base += v;
          }
      }
      if (i % every === 0) add("text", { x: cx, y: 162, fill: "var(--axis)", "font-size": 10, "text-anchor": "middle" }, slot.label);
      slot.gaps = this._gapsIn(slot.t, slot.end);
      if (slot.gaps.length) add("text", { x: cx, y: Math.max(10, y(total(slot, up)) - 4), fill: "#e0a030", "font-size": 11, "text-anchor": "middle" }, "⚠");
    });
    svg._chart = { bars: true, slots, series, width, left, right, slotWidth, cursor, top: y(max), bottom: y(-max) };
    if (svg._lastHover !== void 0) this._hoverBar(svg, svg._tip, svg._lastHover);
  }
  _hoverBar(svg, tip, i) {
    const chart = svg._chart, slot = chart.slots[i];
    if (!slot) return this._hideHover(svg, tip);
    const x = chart.left + chart.slotWidth * i;
    for (const [k, v] of Object.entries({ x, width: chart.slotWidth, y: chart.top, height: chart.bottom - chart.top, display: "inline" })) chart.cursor.setAttribute(k, v);
    const row = (s, v, forecast) => {
      const line = document.createElement("div"), dot = Object.assign(document.createElement("i"), { className: "dot" });
      dot.style.background = s.color;
      line.append(dot, s.name, ...forecast ? [" ", Object.assign(document.createElement("em"), { textContent: "forecast" })] : [], Object.assign(document.createElement("span"), { textContent: `${v.toFixed(2)} kWh` }));
      return line;
    };
    const lines = [
      ...chart.series.filter((s) => slot.values[s.index] > 5e-3).map((s) => row(s, slot.values[s.index], false)),
      ...chart.series.filter((s) => slot.forecast?.[s.index] > 5e-3).map((s) => row(s, slot.forecast[s.index], true))
    ];
    if (slot.gaps?.length) {
      const line = Object.assign(document.createElement("div"), { className: "gaptip", textContent: `⚠ No data recorded: ${this._gapText(slot.gaps)}` });
      lines.push(line);
    }
    tip.replaceChildren(Object.assign(document.createElement("b"), { textContent: slot.title }), ...lines.length ? lines : [Object.assign(document.createElement("em"), { textContent: "No data" })]);
    tip.hidden = false;
    const scale = svg.getBoundingClientRect().width / chart.width, cssX = (x + chart.slotWidth) * scale;
    const fitsRight = cssX + 8 + tip.offsetWidth <= svg.clientWidth;
    tip.style.left = `${fitsRight ? cssX + 8 : Math.max(0, x * scale - 8 - tip.offsetWidth)}px`;
    this._placeTip(tip);
  }
  // Energy per interval comes from the lifetime counters' recorder statistics; each interval is split into
  // flows between sources and consumers and the splits are added up.
  async _loadStatistics() {
    const stat = this._stat;
    if (!this._hass || !stat || !this.config.show_energy_statistics) return;
    this._statControls();
    if (typeof this._hass.callWS !== "function") {
      this._text("statStatus", "Statistics unavailable");
      return;
    }
    const { sourceIds, sinkIds, ids } = this._statIds();
    if (!ids.length) {
      stat.flows = null;
      this._drawStat();
      this._text("statStatus", "No energy statistics sensors");
      return;
    }
    const request = this._statRequest = (this._statRequest ?? 0) + 1;
    this._text("statStatus", "Loading…");
    const [start, end] = statWindow(stat.range, stat.date, this._zone);
    const fetchStatistics = (period) => this._statistics(ids, start, end, period, ["change"]);
    try {
      let period = STAT_PERIODS[stat.range], result = await fetchStatistics(period);
      if (period === "5minute" && !ids.some((id) => result[id]?.length)) result = await fetchStatistics(period = "hour");
      if (request !== this._statRequest) return;
      const buckets = /* @__PURE__ */ new Map();
      for (const id of ids) {
        const factor = this._factor(id);
        for (const row of result[id] ?? []) {
          const time = typeof row.start === "number" ? row.start : Date.parse(row.start);
          if (!buckets.has(time)) buckets.set(time, {});
          buckets.get(time)[id] = Math.max(0, Number(row.change) * factor || 0);
        }
      }
      const flows = STAT_SOURCES.map(() => STAT_SINKS.map(() => 0)), raw = {};
      for (const values of buckets.values()) {
        const read = (found) => Array.isArray(found) ? found.reduce((sum, id) => sum + (values[id] ?? 0), 0) : 0;
        for (const [id, value] of Object.entries(values)) raw[id] = (raw[id] ?? 0) + value;
        const sources = sourceIds.map(read), sinks = sinkIds.map(read), load = STAT_SINKS.findIndex((def) => !def.key);
        sinks[load] = Math.max(0, sources.reduce((a, b) => a + b, 0) - sinks.reduce((a, b, j) => a + (j === load ? 0 : b), 0));
        allocateFlows(sources, sinks).forEach((row, i) => row.forEach((v, j) => {
          flows[i][j] += v;
        }));
      }
      Object.assign(stat, { flows, sourceIds, sinkIds });
      const debug = this._id("statDebug");
      debug.hidden = !this.config.debug_energy_statistics;
      debug.textContent = Object.entries(raw).map(([id, value]) => `${id}: ${value.toFixed(2)} kWh`).join("\n");
      const download = this._id("statDownload");
      this._id("statData").hidden = debug.hidden;
      if (!debug.hidden) {
        URL.revokeObjectURL(download.href);
        const data = { range: stat.range, period, start: start.toISOString(), end: end.toISOString(), ids, sourceIds, sinkIds, flows, buckets: [...buckets].sort((a, b) => a[0] - b[0]).map(([time, values]) => ({ time, ...values })) };
        this._statJson = JSON.stringify(data);
        download.href = URL.createObjectURL(new Blob([this._statJson], { type: "application/json" }));
      }
      this._text("statStatus", buckets.size ? `Estimated split · ${{ "5minute": "5-minute", hour: "hourly", day: "daily" }[period]} data` : "No recorded energy in this range");
      this._drawStat();
    } catch (error) {
      if (request !== this._statRequest) return;
      stat.flows = null;
      this._drawStat();
      this._text("statStatus", "Statistics unavailable");
    }
  }
  _drawStat() {
    const stat = this._stat, svg = this._id("statChart");
    if (!svg || !stat) return;
    this._id("statBusy").hidden = true;
    const summary = this._id("statSummary"), cards = this._id("statCards");
    const clear = () => {
      svg.replaceChildren();
      svg.removeAttribute("viewBox");
      svg.style.height = "";
      summary.hidden = true;
      cards.replaceChildren();
    };
    const { flows } = stat;
    if (!flows) return clear();
    const total = (list2, i) => list2 === STAT_SOURCES ? flows[i].reduce((a, b) => a + b, 0) : flows.reduce((a, row) => a + row[i], 0);
    const nodes = (list2, ids) => list2.map((def, i) => ({ ...def, i, total: total(list2, i), shown: !!ids[i] })).filter((node) => node.shown);
    const left = nodes(STAT_SOURCES, stat.sourceIds), right = nodes(STAT_SINKS, stat.sinkIds);
    const sum = (list2) => list2.reduce((a, node) => a + node.total, 0);
    const most = Math.max(sum(left), sum(right));
    if (!(most > 0)) return clear();
    const kWh = (v) => v.toLocaleString(void 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const width = Math.max(280, svg.clientWidth || 600), compact = width < 520;
    const nodeWidth = compact ? 78 : 124, gap = 8, scale = ((compact ? 300 : 330) - gap * (Math.max(left.length, right.length) - 1)) / most;
    const place = (list2) => {
      let y = 0;
      for (const node of list2) {
        node.h = node.total > 0 ? Math.max(52, node.total * scale) : 22;
        node.y = y;
        y += node.h + gap;
      }
      return y - gap;
    };
    const height = Math.max(place(left), place(right)) + 4;
    const xLeft = nodeWidth, xRight = width - nodeWidth, middle = (xLeft + xRight) / 2;
    const selection = stat.selection && (stat.selection.side === "src" ? left : right).find((node) => node.i === stat.selection.index) ? stat.selection : null;
    const used = /* @__PURE__ */ new Map(), ribbons = [];
    for (const a of left) for (const b of right) {
      const value = flows[a.i][b.i];
      if (!(value > 0)) continue;
      const heightA = value / a.total * a.h, heightB = value / b.total * b.h, y0 = a.y + (used.get(a) ?? 0), y1 = b.y + (used.get(b) ?? 0);
      used.set(a, (used.get(a) ?? 0) + heightA);
      used.set(b, (used.get(b) ?? 0) + heightB);
      const related = selection && (selection.side === "src" ? a.i === selection.index : b.i === selection.index);
      ribbons.push({ a, b, value, heightA, heightB, y0, y1, related });
    }
    const labels = ribbons.filter((r) => r.related).map((r) => ({ r, y: selection.side === "src" ? r.y0 + r.heightA / 2 : r.y1 + r.heightB / 2 })).sort((p, q) => p.y - q.y);
    labels.forEach((label, i) => {
      if (i) label.y = Math.max(label.y, labels[i - 1].y + 13);
    });
    const touched = new Set(ribbons.filter((r) => r.related).flatMap((r) => [r.a, r.b]));
    const column = (list2, side, x) => list2.map((node) => {
      const chosen2 = selection?.side === side && selection.index === node.i;
      const dim = selection && !chosen2 && !touched.has(node) ? " dim" : "";
      const exchanged = selection && selection.side !== side && touched.has(node) ? side === "snk" ? flows[selection.index][node.i] : flows[node.i][selection.index] : null;
      const value = kWh(exchanged ?? node.total), size = Math.min(15, (nodeWidth - 14) / (value.length * 0.6));
      const text3 = (exchanged ?? node.total) > 0 ? `<text class="sktext" x="${x + 8}" y="${node.y + 15}" font-size="11" font-weight="700">${node.name}</text><text class="sktext" x="${x + 8}" y="${node.y + 32}" font-size="${size.toFixed(1)}" font-weight="700">${value}</text><text class="sktext" x="${x + 8}" y="${node.y + 45}" font-size="11">kWh</text>${selection || node.h < 76 ? "" : `<text class="sktext" x="${x + 8}" y="${node.y + node.h - 8}" font-size="11">${(node.total / sum(list2) * 100).toFixed(2)}%</text>`}` : `<text class="sktext" x="${x + 8}" y="${node.y + 15}" font-size="${compact ? 10 : 11}" font-weight="700">${node.name} 0 kWh</text>`;
      return `<g class="skn${dim}" data-side="${side}" data-index="${node.i}" tabindex="0" role="button" aria-pressed="${chosen2}" aria-label="${node.name} ${value} kWh"><rect class="skbox" x="${x}" y="${node.y}" width="${nodeWidth}" height="${node.h}" rx="6" fill="${node.color}"${chosen2 ? ' stroke="var(--fg)" stroke-width="2"' : ""}/>${text3}</g>`;
    }).join("");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.height = `${height}px`;
    svg.innerHTML = `<defs>${ribbons.map((r) => `<linearGradient id="skg${r.a.i}-${r.b.i}"><stop offset="0" style="stop-color:${r.a.color}"/><stop offset="1" style="stop-color:${r.b.color}"/></linearGradient>`).join("")}</defs>` + ribbons.map((r) => `<path class="skr${selection ? r.related ? " on" : " dim" : ""}" fill="url(#skg${r.a.i}-${r.b.i})" d="M${xLeft} ${r.y0} C${middle} ${r.y0} ${middle} ${r.y1} ${xRight} ${r.y1} L${xRight} ${r.y1 + r.heightB} C${middle} ${r.y1 + r.heightB} ${middle} ${r.y0 + r.heightA} ${xLeft} ${r.y0 + r.heightA} Z"/>`).join("") + labels.map(({ r, y }) => selection.side === "src" ? `<text class="skpct" x="${xLeft + 6}" y="${y + 4}">${(r.value / r.a.total * 100).toFixed(2)}%</text>` : `<text class="skpct" text-anchor="end" x="${xRight - 6}" y="${y + 4}">${(r.value / r.b.total * 100).toFixed(2)}%</text>`).join("") + column(left, "src", 0) + column(right, "snk", width - nodeWidth);
    if (!selection) {
      summary.hidden = true;
      cards.replaceChildren();
      return;
    }
    const chosen = (selection.side === "src" ? left : right).find((node) => node.i === selection.index);
    const others = selection.side === "src" ? right : left;
    summary.hidden = false;
    summary.innerHTML = `<b>${kWh(chosen.total)}</b><small>kWh</small><div>${chosen.caption}</div>`;
    cards.innerHTML = others.map((other) => {
      const value = selection.side === "src" ? flows[chosen.i][other.i] : flows[other.i][chosen.i];
      return value > 0 ? `<div class="statcard"><b>${(value / chosen.total * 100).toFixed(2)}%</b><span>${other.caption}</span><span>${kWh(value)} kWh</span></div>` : "";
    }).join("");
  }
  // Power metrics show the day Energy shows: today live, or a past day from the recorder's history, else, beyond it,
  // from the hourly means of the long-term statistics, each placed at the middle of its hour.
  async _loadHistory() {
    if (!this._hass)
      return;
    const request = this._historyRequest = (this._historyRequest ?? 0) + 1, view = this._view(), past = view.live ? null : view;
    this._barsRequest = (this._barsRequest ?? 0) + 1;
    if (this._id("chart")._chart?.bars) this._hideHover(this._id("chart"), this._id("chartTip"));
    this._id("legendPower").hidden = false;
    this._id("legendBars").hidden = true;
    const balance = this._homeFromBalance();
    const specs = CHART_SERIES.map((s) => ({ ...s, id: this._ent(s.key) })).filter((s) => s.id && (!s.optional || this._has(s.id)) && !(balance && s.key === "home_power"));
    const ids = specs.map((s) => s.id);
    this._text("chartTitle", past ? "Power metrics" : "Power metrics · Today");
    try {
      const [from, to] = past ? [past.start, past.end] : [];
      let { start, data } = await this._history(ids, from, to);
      let hourly = false;
      if (past && !this._series(data, ids).some((points) => points.length > 1)) {
        const statistics = await this._statistics(ids, from, to, "hour", ["mean"]);
        data = ids.map((id) => (statistics?.[id] ?? []).map((row) => ({
          entity_id: id,
          state: String(row.mean),
          last_changed: new Date((typeof row.start === "number" ? row.start : Date.parse(row.start)) + 18e5).toISOString()
        })));
        hourly = true;
      }
      if (request !== this._historyRequest) return;
      this._renderChart(data, specs, start, past ? { hourly } : null);
    } catch (e) {
      if (request !== this._historyRequest) return;
      this._chartLive = null;
      this._text("chartStatus", "Recorder history unavailable");
      this._id("chart").replaceChildren();
    }
    this._id("chartBusy").hidden = true;
    this._updateSunTimes();
  }
  _series(data, ids) {
    const rows = new Map((data || []).filter((a) => a?.length).map((a) => [a[0].entity_id, a]));
    return ids.map((id) => (rows.get(id) || []).map((s) => ({
      t: Date.parse(s.last_changed || s.last_updated),
      v: Number(s.state)
    })).filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v)));
  }
  _renderChart(data, specs, start, past = null) {
    const notes = {
      Battery: (v) => v > 5e-3 ? "discharging" : v < -5e-3 ? "charging" : "",
      Grid: (v) => v > 5e-3 ? "import" : v < -5e-3 ? "export" : "",
      EVDC: (v) => v > 5e-3 ? "discharging" : v < -5e-3 ? "charging" : ""
    };
    const series = this._series(data, specs.map((s) => s.id)).map((points, i) => {
      const k = this._chartFactor(specs[i]);
      return {
        points: k === 1 ? points : points.map((p) => ({ t: p.t, v: p.v * k })),
        color: specs[i].color,
        name: specs[i].name,
        note: notes[specs[i].name]
      };
    });
    let home = null;
    if (this._homeFromBalance()) {
      const times = [...new Set(series.flatMap((s) => s.points.map((p) => p.t)))].sort((a, b) => a - b);
      const spec = CHART_SERIES.find((s) => s.key === "home_power");
      home = { points: times.map((t) => ({ t, v: Math.min(0, -series.reduce((sum, s) => sum + (this._valueAt(s.points, t) ?? 0), 0)) })), color: spec.color, name: spec.name };
      series.push(home);
    }
    this._chartLive = { specs, series, start, home, past };
    if (this._showPowerChart()) this._chartStatus();
    else this._text("chartStatus", `No recorded power history ${past ? "that day" : "today"}`);
  }
  // The power metrics chart: the day's recorded series, then, today, the forecast for the rest of the day.
  _showPowerChart() {
    const live = this._chartLive;
    if (!live) return false;
    const forecast = live.past ? null : this._chartForecast;
    this._showChart(this._id("chart"), [...live.series, ...forecast?.series ?? []], live.start, true);
    this._id("legendForecast").hidden = !forecast;
    return live.series.some((s) => s.points.length > 1);
  }
  _chartStatus() {
    const past = this._chartLive?.past;
    if (past) return this._text("chartStatus", past.hourly ? "Hourly averages" : "Midnight → midnight");
    const source = this._chartForecast?.source;
    this._text("chartStatus", `Midnight → now${source ? ` · forecast from ${source}` : ""}`);
  }
  // Forecast for the rest of today, drawn dashed as in Sigenergy's app. Solar comes from Home Assistant's solar forecast
  // (Forecast.Solar, Open-Meteo, Solcast… as set up in the Energy dashboard) when there is one; otherwise, like the
  // home's load, from its average at each time of day over the last 7 days of recorder statistics.
  async _loadForecast() {
    this._forecastAt = Date.now();
    const request = this._forecastRequest = (this._forecastRequest ?? 0) + 1;
    if (typeof this._hass?.callWS !== "function") {
      this._chartForecast = this._solarHours = this._solarSlots = null;
      return;
    }
    const zone = this._zone, now = Date.now(), today = zoneMidnight(now, zone), day = zoneParts(today, zone);
    const end = zoneDate(zone, day.y, day.m, day.d + 1).getTime();
    const hours = /* @__PURE__ */ new Map(), days = /* @__PURE__ */ new Map(), slots = /* @__PURE__ */ new Map();
    try {
      const forecasts = await this._hass.callWS({ type: "energy/solar_forecast" });
      for (const forecast of Object.values(forecasts ?? {}))
        for (const [key, wh] of Object.entries(forecast?.wh_hours ?? {})) {
          const t = Date.parse(key);
          if (!Number.isFinite(Number(wh)) || t < today.getTime()) continue;
          if (t >= end) {
            const d = zoneMidnight(t, zone).getTime();
            days.set(d, (days.get(d) ?? 0) + Number(wh) / 1e3);
            continue;
          }
          const p = zoneParts(t, zone), hour = zoneDate(zone, p.y, p.m, p.d, p.h).getTime();
          hours.set(hour, (hours.get(hour) ?? 0) + Number(wh) / 1e3);
          slots.set(t, (slots.get(t) ?? 0) + Number(wh) / 1e3);
        }
    } catch (e) {
    }
    let recorded = null;
    const hourId = this._forecastEntity("energy_current_hour");
    if (hourId && typeof this._hass.callApi === "function") {
      try {
        const [points] = this._series((await this._history([hourId], today)).data, [hourId]);
        if (points.length) recorded = { id: hourId, points, factor: this._factor(hourId) };
      } catch (e) {
      }
    }
    if (request !== this._forecastRequest) return;
    this._solarHours = hours.size ? hours : null;
    this._solarSlots = slots.size ? [...slots].sort((a, b) => a[0] - b[0]) : null;
    this._forecastRecorded = recorded;
    this._updateForecastTile();
    if (!this.config.show_forecast || !this._shown.has("metrics")) {
      this._chartForecast = this._energyForecast = null;
      return;
    }
    const spec = (key) => ({ ...CHART_SERIES.find((s) => s.key === key), id: this._ent(key) });
    const specs = ["pv_power", "home_power"].map(spec).filter((spec2) => this._has(spec2.id));
    const parts = this._homeFromBalance() ? ["pv_power", "grid_import_power", "grid_export_power", "battery_power", "ac_charger_power", "dc_charger_power"].map(spec).filter((spec2) => this._has(spec2.id)) : [];
    const ahead = (points) => {
      const at = this._valueAt(points, now), rest2 = points.filter((p) => p.t > now && p.t <= end);
      return at === null ? rest2 : [{ t: now, v: at }, ...rest2];
    };
    let solar = null;
    const breaks = [];
    if (hours.size) {
      solar = [];
      const known = [...hours.keys()].filter((t) => t >= today.getTime() && t < end), first = Math.min(...known), last = Math.max(...known);
      let missing = false;
      for (let h = 0, t = today.getTime(); t < end; t = zoneDate(zone, day.y, day.m, day.d, ++h).getTime()) {
        if (!hours.has(t) && t > first && t < last) {
          missing = true;
          continue;
        }
        if (missing) breaks.push({ start: solar[solar.length - 1].t, end: t + 18e5 });
        missing = false;
        solar.push({ t: t + 18e5, v: hours.get(t) ?? 0 });
      }
    }
    let history = {}, slot = 3e5;
    const ids = [.../* @__PURE__ */ new Set([...specs.map((spec2) => spec2.id).filter((id, i) => !(solar && specs[i].key === "pv_power")), ...parts.map((spec2) => spec2.id)])];
    if (ids.length) {
      const from = zoneDate(zone, day.y, day.m, day.d - 7);
      const fetch2 = (period) => this._statistics(ids, from, today, period, ["mean"]).catch(() => ({}));
      history = await fetch2("5minute");
      if (!ids.some((id) => history[id]?.length)) {
        history = await fetch2("hour");
        slot = 36e5;
      }
    }
    if (request !== this._forecastRequest) return;
    const profile = (spec2) => {
      const slots2 = /* @__PURE__ */ new Map(), k = this._chartFactor(spec2);
      for (const row of history[spec2.id] ?? []) {
        const v = Number(row.mean);
        if (!Number.isFinite(v)) continue;
        const p = zoneParts(typeof row.start === "number" ? row.start : Date.parse(row.start), zone), minute = p.h * 60 + p.min;
        const sum = slots2.get(minute) ?? [0, 0];
        sum[0] += v * k;
        sum[1]++;
        slots2.set(minute, sum);
      }
      return [...slots2].sort((a, b) => a[0] - b[0]).map(([minute, [total, count]]) => ({ t: zoneDate(zone, day.y, day.m, day.d, Math.floor(minute / 60)).getTime() + minute % 60 * 6e4 + slot / 2, v: total / count }));
    };
    let series = specs.map((spec2) => {
      const forecast = spec2.key === "pv_power" && solar;
      const points = ahead(forecast ? solar.map((p) => ({ t: p.t, v: p.v * (spec2.negate ? -1 : 1) })) : profile(spec2));
      return { points, color: spec2.color, name: spec2.name, forecast: true, ...forecast && breaks.length ? { breaks } : {} };
    });
    let homeDay = specs.some((spec2) => spec2.key === "home_power") ? profile(spec("home_power")) : [];
    if (parts.length) {
      const slots2 = /* @__PURE__ */ new Map();
      for (const part of parts) for (const p of profile(part)) slots2.set(p.t, (slots2.get(p.t) ?? 0) + p.v);
      const home = CHART_SERIES.find((s) => s.key === "home_power");
      homeDay = [...slots2].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v: Math.min(0, -v) }));
      series.push({ points: ahead(homeDay), color: home.color, name: home.name, forecast: true });
    }
    series = series.filter((s) => s.points.length > 1);
    this._chartForecast = series.length ? { series, source: solar ? "the solar forecast and the last 7 days" : "the last 7 days" } : null;
    const energy = ({ points, breaks: breaks2 }) => points.reduce((sum, p, i) => !i || breaks2?.some((b) => points[i - 1].t < b.end && p.t > b.start) ? sum : sum + Math.abs(p.v + points[i - 1].v) / 2 * (p.t - points[i - 1].t) / 36e5, 0);
    const rest = (name) => {
      const found = series.find((s) => s.name === name);
      return found ? energy(found) : null;
    };
    this._energyForecast = { today: [rest("Solar"), rest("Home")], days, load: homeDay.length ? homeDay.reduce((sum, p) => sum + Math.abs(p.v), 0) * slot / 36e5 : null };
    if (this._showPowerChart()) this._chartStatus();
    const view = this._view();
    if (view.range !== "Day" && view.current && this._shown.has("metrics")) this._loadBars();
  }
  _chartFactor(spec) {
    return this._factor(spec.id) * (spec.negate ? -1 : 1) * (spec.key === "battery_power" ? this._batterySign() : 1);
  }
  // Extends the drawn series with the current sensor values and redraws just the chart.
  _advanceChart() {
    const live = this._chartLive;
    if (!live || live.past || !this._hass) return;
    const t = Date.now();
    live.specs.forEach((spec, i) => {
      const v = this._num(spec.id);
      if (v !== null) live.series[i].points.push({ t, v: v * this._chartFactor(spec) });
    });
    const home = live.home && this._homePower();
    if (home !== null && home !== void 0 && live.home) live.home.points.push({ t, v: -home });
    this._id("chart")._redraw?.();
  }
  // Draws now and again whenever the chart is resized; returns whether any series has data.
  _showChart(svg, series, start, signed, top, window2) {
    svg._redraw = () => this._plot(svg, series, start, signed, top, window2);
    svg._redraw();
    return series.some((s) => s.points.length > 1);
  }
  // As in Sigenergy's app, the time axis spans the whole day, midnight to midnight in Home Assistant's time zone (23 or
  // 25 hours when the clocks change), and the lines run from midnight to now. A [window] ends at [window.end] instead,
  // with [window.fit] fitting the value axis to the data rather than starting it at 0.
  _plot(svg, series, start, signed, top, window2) {
    const now = Date.now(), day = zoneParts(start, this._zone), hour = (h) => zoneDate(this._zone, day.y, day.m, day.d, h).getTime();
    const end = window2?.end ?? hour(24);
    const width = Math.max(240, svg.clientWidth || 900), height = 170;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.replaceChildren();
    const ns2 = "http://www.w3.org/2000/svg";
    const add = (tag, attrs, text3) => {
      const el = document.createElementNS(ns2, tag);
      for (const [k, v] of Object.entries(attrs))
        el.setAttribute(k, v);
      if (text3 !== void 0)
        el.textContent = text3;
      svg.append(el);
      return el;
    };
    const values = series.filter((s) => !s.tipOnly).flatMap((s) => s.points.map((p) => Math.abs(p.v)));
    const peak = Math.max(1, ...values), step = 10 ** Math.floor(Math.log10(peak)) / 2;
    let max = top ?? (signed ? Math.ceil(peak / step - 1e-9) * step : Math.max(1, Math.ceil(Math.max(0, ...values))));
    let low = 0, places = null;
    if (window2?.fit && values.length) {
      const all = series.filter((s) => !s.tipOnly).flatMap((s) => s.points.map((p) => p.v)), least = Math.min(...all), most = Math.max(...all);
      const nice = (v) => {
        const e = 10 ** Math.floor(Math.log10(v));
        return [1, 2, 2.5, 5, 10].map((m) => m * e).find((m) => m >= v * (1 - 1e-9));
      };
      let gap = nice(Math.max(most - least, Math.abs(most) * 0.02, 1e-3) * 0.6);
      while (Math.floor(least / gap) * gap + 2 * gap < most) gap = nice(gap * 1.01);
      low = Math.floor(least / gap) * gap;
      max = low + 2 * gap;
      places = [gap, low].reduce((d, v) => {
        while (d < 4 && Math.abs(Math.round(v * 10 ** d) - v * 10 ** d) > 1e-6) d++;
        return d;
      }, 0);
    }
    const left = 38, right = width - 12;
    const x = (t) => left + (right - left) * (t - start) / Math.max(1, end - start);
    const y = signed ? (v) => 78 - 65 * v / max : (v) => 143 - 130 * (v - low) / (max - low);
    for (const v of signed ? [-max, 0, max] : [low, (low + max) / 2, max]) {
      add("line", { x1: left, y1: y(v), x2: right, y2: y(v), stroke: "var(--grid)", "stroke-dasharray": "3 5" });
      add("text", { x: 2, y: y(v) + 4, fill: "var(--axis)", "font-size": 10 }, v.toFixed(places ?? (max < 10 && v % 1 ? 1 : 0)));
    }
    const time = (h) => add("text", { x: x(hour(h)), y: 162, fill: "var(--axis)", "font-size": 10, "text-anchor": "middle" }, `${String(zoneParts(hour(h), this._zone).h).padStart(2, "0")}:00`);
    if (window2) for (let h = 0; h < 72 && hour(h) <= end; h++) {
      if (hour(h) >= start && zoneParts(hour(h), this._zone).h % 4 === 0) time(h);
    }
    else for (let h = 0; h < 24; h += 4) time(h);
    const gaps = svg === this._id("chart") && this._chartLive ? this._gapsIn(start, end) : [];
    for (const g of gaps) {
      const a = x(Math.max(start, g.start)), b = x(Math.min(end, g.end));
      add("rect", { x: a, y: y(max), width: Math.max(1, b - a), height: (signed ? y(-max) : y(low)) - y(max), fill: "var(--grid)", opacity: 0.35 });
      add("text", { x: (a + b) / 2, y: y(max) + 12, fill: "#e0a030", "font-size": 11, "text-anchor": "middle" }, "⚠");
    }
    for (const { points, color, forecast, tipOnly, breaks = [] } of series) {
      if (points.length < 2 || tipOnly)
        continue;
      const d = points.map((p, j) => `${j && ![...gaps, ...breaks].some((g) => points[j - 1].t < g.end && p.t > g.start) ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
      add("path", { d, fill: "none", stroke: color, "stroke-width": forecast ? 1.4 : 1.7, "stroke-linejoin": "round", ...forecast ? { "stroke-dasharray": "5 4" } : {} });
    }
    const cursor = add("g", { display: "none" });
    const line = document.createElementNS(ns2, "line");
    line.setAttribute("stroke", "var(--cursor)");
    line.setAttribute("stroke-dasharray", "2 3");
    cursor.append(line);
    const dots = series.map(({ color }) => {
      const dot = document.createElementNS(ns2, "circle");
      dot.setAttribute("r", 3.5);
      dot.setAttribute("fill", color);
      dot.setAttribute("stroke", "var(--dot-edge)");
      dot.setAttribute("stroke-width", 1.5);
      cursor.append(dot);
      return dot;
    });
    svg._chart = { series, start, end, now, width, left, right, x, y, top: y(max), bottom: y(signed ? -max : low), cursor, line, dots, gaps };
    if (svg._lastHover !== void 0) this._hoverAt(svg, svg._tip, svg._lastHover);
  }
  // Linear interpolation between recorded states, matching the drawn line.
  _valueAt(points, t) {
    if (!points.length || t < points[0].t) return null;
    let lo = 0, hi = points.length - 1;
    if (t >= points[hi].t) return points[hi].v;
    while (hi - lo > 1) {
      const mid2 = lo + hi >> 1;
      if (points[mid2].t <= t) lo = mid2;
      else hi = mid2;
    }
    const a = points[lo], b = points[hi];
    return a.v + (b.v - a.v) * (t - a.t) / Math.max(1, b.t - a.t);
  }
  _hoverChart(svg, tip, e) {
    const chart = svg._chart;
    if (!chart) return;
    const rect = svg.getBoundingClientRect();
    const ux = (e.clientX - rect.left) * chart.width / rect.width;
    if (ux < chart.left || ux > chart.right) return this._hideHover(svg, tip);
    svg._tip = tip;
    if (chart.bars) {
      svg._lastHover = Math.min(chart.slots.length - 1, Math.floor((ux - chart.left) / chart.slotWidth));
      return this._hoverBar(svg, tip, svg._lastHover);
    }
    const t = chart.start + (ux - chart.left) / (chart.right - chart.left) * (chart.end - chart.start);
    svg._lastHover = chart.series.some((s) => s.forecast) ? t : Math.min(chart.now, t);
    this._hoverAt(svg, tip, svg._lastHover);
  }
  _hoverAt(svg, tip, t) {
    const chart = svg._chart;
    const px = chart.x(t);
    chart.line.setAttribute("x1", px);
    chart.line.setAttribute("x2", px);
    chart.line.setAttribute("y1", chart.top);
    chart.line.setAttribute("y2", chart.bottom);
    const rows = /* @__PURE__ */ new Map(), ahead = t > chart.now;
    chart.series.forEach((s, i) => {
      const v = !!s.forecast === ahead && !s.breaks?.some((b) => b.start < t && t < b.end) ? this._valueAt(s.points, t) : null;
      chart.dots[i].setAttribute("display", v === null || s.tipOnly ? "none" : "inline");
      if (v === null) return;
      chart.dots[i].setAttribute("cx", px);
      chart.dots[i].setAttribute("cy", chart.y(v));
      const row = rows.get(s.name) ?? { ...s, v: 0 };
      row.v += v;
      rows.set(s.name, row);
    });
    chart.cursor.setAttribute("display", "inline");
    const time = new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: this._zone });
    const lines = [...rows.values()].map((r) => {
      const note = r.note?.(r.v);
      const line = document.createElement("div");
      const dot = Object.assign(document.createElement("i"), { className: "dot" });
      dot.style.background = r.color;
      line.append(dot, String(r.name));
      if (note) line.append(" ", Object.assign(document.createElement("em"), { textContent: note }));
      const value = r.digits !== void 0 ? `${r.v.toFixed(r.digits)}${r.unit ? `${r.unit === "%" ? "" : " "}${r.unit}` : ""}` : r.unit ? `${Math.abs(r.v).toFixed(2)} ${r.unit}` : formatPower(r.v);
      line.append(Object.assign(document.createElement("span"), { textContent: value }));
      return line;
    });
    const gap = chart.gaps?.filter((g) => g.start <= t && t < g.end) ?? [];
    if (gap.length) {
      lines.splice(0, lines.length, Object.assign(document.createElement("div"), { className: "gaptip", textContent: `⚠ No data recorded: ${this._gapText(gap)}` }));
      chart.dots.forEach((dot) => dot.setAttribute("display", "none"));
    }
    tip.replaceChildren(Object.assign(document.createElement("b"), { textContent: ahead ? `${time} · forecast` : time }), ...lines.length ? lines : [Object.assign(document.createElement("em"), { textContent: "No data" })]);
    tip.hidden = false;
    const scale = svg.getBoundingClientRect().width / chart.width;
    const cssX = px * scale;
    const fitsRight = cssX + 14 + tip.offsetWidth <= svg.clientWidth;
    tip.style.left = `${fitsRight ? cssX + 14 : Math.max(0, cssX - 14 - tip.offsetWidth)}px`;
    this._placeTip(tip);
  }
  // A tip taller than the room left below the chart moves up, so the card's edge doesn't cut it.
  _placeTip(tip) {
    tip.style.top = "";
    const card = tip.closest("ha-card, .dlg")?.getBoundingClientRect(), box = tip.getBoundingClientRect();
    if (!card) return;
    const over = box.bottom - (card.bottom - 8);
    if (over > 0) tip.style.top = `${box.top - tip.offsetParent.getBoundingClientRect().top - Math.min(over, box.top - card.top - 8)}px`;
  }
  _hideHover(svg, tip) {
    svg._lastHover = void 0;
    tip.hidden = true;
    if (svg._chart) svg._chart.cursor.setAttribute("display", "none");
  }
};
var TRANSPARENT_IMAGE = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIHZpZXdCb3g9IjAgMCAxIDEiPjwvc3ZnPgo=";
var EQUIPMENT_URL = (name) => ({ "sigen-inverter.svg": "data:image/svg+xml;base64,PCEtLSBTUERYLUxpY2Vuc2UtSWRlbnRpZmllcjogQXBhY2hlLTIuMCAtLT4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA3MCA4NCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSJHZW5lcmljIGludmVydGVyIj4KICA8cmVjdCB4PSIzIiB5PSIyIiB3aWR0aD0iNjQiIGhlaWdodD0iNzkiIHJ4PSI4IiBmaWxsPSIjZWRmMmY0IiBzdHJva2U9IiM1MzY2NmMiIHN0cm9rZS13aWR0aD0iMiIvPgogIDxyZWN0IHg9IjE0IiB5PSIxNyIgd2lkdGg9IjQyIiBoZWlnaHQ9IjI1IiByeD0iNCIgZmlsbD0iIzIzM2Y0YiIvPgogIDxwYXRoIGQ9Ik0yMCAzMGg5bDQtNyA1IDEzIDQtNmg4IiBmaWxsPSJub25lIiBzdHJva2U9IiM2ZmUwYzciIHN0cm9rZS13aWR0aD0iMiIvPgogIDxjaXJjbGUgY3g9IjM1IiBjeT0iNTUiIHI9IjMiIGZpbGw9IiMxOWI1OTUiLz4KICA8cGF0aCBkPSJNMTggNjdoMzRtLTM0IDVoMzQiIHN0cm9rZT0iIzkxYTFhNiIgc3Ryb2tlLXdpZHRoPSIyIi8+Cjwvc3ZnPgo=", "sigen-battery.svg": "data:image/svg+xml;base64,PCEtLSBTUERYLUxpY2Vuc2UtSWRlbnRpZmllcjogQXBhY2hlLTIuMCAtLT4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA5NiAxMDAiIHJvbGU9ImltZyIgYXJpYS1sYWJlbD0iR2VuZXJpYyBiYXR0ZXJ5Ij4KICA8cmVjdCB4PSI0IiB5PSIyIiB3aWR0aD0iODgiIGhlaWdodD0iOTUiIHJ4PSI4IiBmaWxsPSIjZWRmMmY0IiBzdHJva2U9IiM1MzY2NmMiIHN0cm9rZS13aWR0aD0iMiIvPgogIDxwYXRoIGQ9Ik01IDM0aDg2TTUgNjVoODYiIHN0cm9rZT0iI2EzYjFiNiIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPHJlY3QgeD0iMzQiIHk9IjkiIHdpZHRoPSIyNSIgaGVpZ2h0PSIxNiIgcng9IjIiIGZpbGw9IiMyMzNmNGIiLz4KICA8cGF0aCBkPSJNNTkgMTRoM3Y2aC0zTTM5IDEzdjhtNi04djhtNi04djgiIHN0cm9rZT0iIzZmZTBjNyIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPGNpcmNsZSBjeD0iNDgiIGN5PSI0NyIgcj0iMi41IiBmaWxsPSIjMTliNTk1Ii8+PGNpcmNsZSBjeD0iNDgiIGN5PSI3OCIgcj0iMi41IiBmaWxsPSIjMTliNTk1Ii8+Cjwvc3ZnPgo=", "charger.svg": "data:image/svg+xml;base64,PCEtLSBTUERYLUxpY2Vuc2UtSWRlbnRpZmllcjogQXBhY2hlLTIuMCAtLT4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA1OCA3OCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSJHZW5lcmljIEVWIGNoYXJnZXIiPgogIDxyZWN0IHg9IjciIHk9IjMiIHdpZHRoPSIzNiIgaGVpZ2h0PSI1NiIgcng9IjkiIGZpbGw9IiMyNjNlNDkiIHN0cm9rZT0iI2E3YmJjMyIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPHBhdGggZD0ibTI4IDEzLTggMTRoOGwtNSAxMyAxMy0xOGgtOXoiIGZpbGw9IiM2ZmUwYzciLz4KICA8cGF0aCBkPSJNNDMgMjdoNXE2IDAgNiA2djMycTAgOC04IDhIMzFxLTcgMC03LTd2LTYiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzlkYjBiNyIgc3Ryb2tlLXdpZHRoPSIzIi8+CiAgPGNpcmNsZSBjeD0iMjUiIGN5PSI0OCIgcj0iMiIgZmlsbD0iIzZmZTBjNyIvPgo8L3N2Zz4K" })[name];
var ARTWORK = {
  "house_day.png": { size: [1676, 941], href: TRANSPARENT_IMAGE },
  "house_night.png": { size: [1676, 941], href: TRANSPARENT_IMAGE },
  "garage_day.png": { size: [189, 182], at: [437, 246], href: TRANSPARENT_IMAGE },
  "garage_night.png": { size: [182, 168], at: [433, 245], href: TRANSPARENT_IMAGE },
  "charger_day.png": { size: [58, 77.35], at: [1188, 615.33], href: EQUIPMENT_URL("charger.svg") },
  "charger_night.png": { size: [58, 77.35], at: [1188, 615.33], href: EQUIPMENT_URL("charger.svg") }
};
var EQUIPMENT = {
  inverter: { href: EQUIPMENT_URL("sigen-inverter.svg"), x: 265, y: 576, width: 70, height: 84 },
  battery: { href: EQUIPMENT_URL("sigen-battery.svg"), x: 245, y: 686, width: 96, height: 100 }
};
var BASE_LAYOUT = { PHOTO, SCENE, CAR_FRAME, DOUBLE_GARAGE, FADE, FLOWS, LEADERS, READINGS, ARTWORK, EQUIPMENT };

// src/model.js
var TYPES = ["solar", "grid", "home", "inverter", "battery", "charger", "vehicle"];
var PLANT_FIELDS = {
  solar_power: "Solar power",
  home_power: "House power",
  grid_import_power: "Grid import power",
  grid_export_power: "Grid export power",
  battery_soc: "Plant battery state of charge",
  daily_solar_energy: "Solar energy today",
  daily_grid_import_energy: "Grid imported today",
  daily_grid_export_energy: "Grid exported today"
};
var DEVICE_FIELDS = {
  power: "Power",
  soc: "State of charge",
  capacity: "Rated capacity",
  energy: "Energy counter (optional)"
};
var EQUIPMENT_IMAGES = {
  inverter: "data:image/svg+xml;base64,PCEtLSBTUERYLUxpY2Vuc2UtSWRlbnRpZmllcjogQXBhY2hlLTIuMCAtLT4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA3MCA4NCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSJHZW5lcmljIGludmVydGVyIj4KICA8cmVjdCB4PSIzIiB5PSIyIiB3aWR0aD0iNjQiIGhlaWdodD0iNzkiIHJ4PSI4IiBmaWxsPSIjZWRmMmY0IiBzdHJva2U9IiM1MzY2NmMiIHN0cm9rZS13aWR0aD0iMiIvPgogIDxyZWN0IHg9IjE0IiB5PSIxNyIgd2lkdGg9IjQyIiBoZWlnaHQ9IjI1IiByeD0iNCIgZmlsbD0iIzIzM2Y0YiIvPgogIDxwYXRoIGQ9Ik0yMCAzMGg5bDQtNyA1IDEzIDQtNmg4IiBmaWxsPSJub25lIiBzdHJva2U9IiM2ZmUwYzciIHN0cm9rZS13aWR0aD0iMiIvPgogIDxjaXJjbGUgY3g9IjM1IiBjeT0iNTUiIHI9IjMiIGZpbGw9IiMxOWI1OTUiLz4KICA8cGF0aCBkPSJNMTggNjdoMzRtLTM0IDVoMzQiIHN0cm9rZT0iIzkxYTFhNiIgc3Ryb2tlLXdpZHRoPSIyIi8+Cjwvc3ZnPgo=",
  battery: "data:image/svg+xml;base64,PCEtLSBTUERYLUxpY2Vuc2UtSWRlbnRpZmllcjogQXBhY2hlLTIuMCAtLT4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA5NiAxMDAiIHJvbGU9ImltZyIgYXJpYS1sYWJlbD0iR2VuZXJpYyBiYXR0ZXJ5Ij4KICA8cmVjdCB4PSI0IiB5PSIyIiB3aWR0aD0iODgiIGhlaWdodD0iOTUiIHJ4PSI4IiBmaWxsPSIjZWRmMmY0IiBzdHJva2U9IiM1MzY2NmMiIHN0cm9rZS13aWR0aD0iMiIvPgogIDxwYXRoIGQ9Ik01IDM0aDg2TTUgNjVoODYiIHN0cm9rZT0iI2EzYjFiNiIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPHJlY3QgeD0iMzQiIHk9IjkiIHdpZHRoPSIyNSIgaGVpZ2h0PSIxNiIgcng9IjIiIGZpbGw9IiMyMzNmNGIiLz4KICA8cGF0aCBkPSJNNTkgMTRoM3Y2aC0zTTM5IDEzdjhtNi04djhtNi04djgiIHN0cm9rZT0iIzZmZTBjNyIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPGNpcmNsZSBjeD0iNDgiIGN5PSI0NyIgcj0iMi41IiBmaWxsPSIjMTliNTk1Ii8+PGNpcmNsZSBjeD0iNDgiIGN5PSI3OCIgcj0iMi41IiBmaWxsPSIjMTliNTk1Ii8+Cjwvc3ZnPgo=",
  charger: "data:image/svg+xml;base64,PCEtLSBTUERYLUxpY2Vuc2UtSWRlbnRpZmllcjogQXBhY2hlLTIuMCAtLT4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA1OCA3OCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSJHZW5lcmljIEVWIGNoYXJnZXIiPgogIDxyZWN0IHg9IjciIHk9IjMiIHdpZHRoPSIzNiIgaGVpZ2h0PSI1NiIgcng9IjkiIGZpbGw9IiMyNjNlNDkiIHN0cm9rZT0iI2E3YmJjMyIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPHBhdGggZD0ibTI4IDEzLTggMTRoOGwtNSAxMyAxMy0xOGgtOXoiIGZpbGw9IiM2ZmUwYzciLz4KICA8cGF0aCBkPSJNNDMgMjdoNXE2IDAgNiA2djMycTAgOC04IDhIMzFxLTcgMC03LTd2LTYiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzlkYjBiNyIgc3Ryb2tlLXdpZHRoPSIzIi8+CiAgPGNpcmNsZSBjeD0iMjUiIGN5PSI0OCIgcj0iMiIgZmlsbD0iIzZmZTBjNyIvPgo8L3N2Zz4K"
};
var object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var number = (value, min, max, field) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${field} must be a number from ${min} to ${max}`);
  }
  return value;
};
var text = (value, field) => {
  if (typeof value !== "string") throw new Error(`${field} must be text`);
  return value;
};
function imageUrl(value) {
  if (value === void 0 || value === null || value === "") return "";
  text(value, "Image URL");
  if (/[\u0000-\u0020]/.test(value)) throw new Error("Image URLs must not contain spaces; use %20");
  if (/^\/\//.test(value) || /^[a-z][a-z\d+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) {
    throw new Error("Images must use relative paths, /local/ paths or http(s) URLs");
  }
  return value;
}
function entity(value, field) {
  if (value === void 0 || value === null || value === "") return "";
  if (typeof value !== "string" || !/^[a-z_]+\.[a-z0-9_]+$/.test(value)) {
    throw new Error(`${field} must be a full entity ID`);
  }
  return value;
}
function images(config, field) {
  const result = { image: imageUrl(config.image), image_night: imageUrl(config.image_night) };
  if (config.weather_images !== void 0 && !object(config.weather_images)) {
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
  if (value !== void 0 && !object(value)) throw new Error(`${field} must be a mapping`);
  const result = {};
  for (const [key, id] of Object.entries(value ?? {})) {
    if (!Object.hasOwn(fields, key)) throw new Error(`Unknown ${field} key: ${key}`);
    result[key] = entity(id, `${field}.${key}`);
  }
  return result;
}
function list(value, field) {
  if (value === void 0) return [];
  if (!Array.isArray(value)) throw new Error(`${field} must be a list`);
  if (value.length > 100) throw new Error(`${field} is limited to 100 entries`);
  return value;
}
function identifiedList(value, field) {
  const ids = /* @__PURE__ */ new Set();
  return list(value, field).map((item) => {
    if (!object(item) || !/^[a-z][a-z0-9_-]*$/.test(item.id ?? "")) {
      throw new Error(`Each ${field} entry needs an id using lowercase letters, digits, _ or -`);
    }
    if (ids.has(item.id)) throw new Error(`Duplicate ${field} id: ${item.id}`);
    ids.add(item.id);
    return item;
  });
}
function normaliseConfig(input) {
  if (!object(input)) throw new Error("Card configuration must be a mapping");
  if (input.schema_version !== void 0 && input.schema_version !== 1) {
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
      ...item.label_x !== void 0 ? { label_x: number(item.label_x, 0, 100, `${item.id}.label_x`) } : {},
      ...item.label_y !== void 0 ? { label_y: number(item.label_y, 0, 100, `${item.id}.label_y`) } : {},
      entities: bindings(item.entities, DEVICE_FIELDS, `${item.id}.entities`),
      visible_entity: entity(item.visible_entity, `${item.id}.visible_entity`),
      vehicle_pack_entity: entity(item.vehicle_pack_entity, `${item.id}.vehicle_pack_entity`),
      vehicle_pack: text(item.vehicle_pack ?? "", `${item.id}.vehicle_pack`)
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
      ...item,
      points,
      color,
      ...Object.fromEntries(["start", "end"].filter((key) => item[key] !== void 0).map((key) => {
        if (!Array.isArray(item[key]) || item[key].length !== 2) throw new Error(`${item.id}.${key} must be [x, y]`);
        return [key, item[key].map((value) => number(value, 0, 100, `${item.id}.${key}`))];
      })),
      power_entity: entity(item.power_entity, `${item.id}.power_entity`),
      multiplier: number(item.multiplier ?? 1, -1e3, 1e3, `${item.id}.multiplier`),
      threshold: number(item.threshold ?? 25, 0, 1e9, `${item.id}.threshold`)
    };
  });
  const vehicle_packs = identifiedList(input.vehicle_packs, "vehicle_packs").map((item) => ({
    ...item,
    ...images(item, item.id),
    name: text(item.name ?? item.id, `${item.id}.name`)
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
      ...scene,
      ...images(scene, "scene"),
      aspect_ratio: number(scene.aspect_ratio ?? 16 / 9, 0.5, 4, "scene.aspect_ratio")
    },
    equipment,
    connections,
    vehicle_packs
  };
}
function readNumber(hass, id, kind) {
  const state = hass?.states?.[id];
  if (!state || state.state === null || typeof state.state === "boolean" || !String(state.state).trim() || ["unknown", "unavailable", "none"].includes(state.state)) return null;
  const value = Number(state.state);
  if (!Number.isFinite(value)) return null;
  const unit = state.attributes?.unit_of_measurement;
  if (kind === "power") return Object.hasOwn({ W: 1, kW: 1e3, MW: 1e6 }, unit) ? value * { W: 1, kW: 1e3, MW: 1e6 }[unit] : null;
  if (kind === "energy" || kind === "capacity") return Object.hasOwn({ Wh: 1e-3, kWh: 1, MWh: 1e3 }, unit) ? value * { Wh: 1e-3, kWh: 1, MWh: 1e3 }[unit] : null;
  return unit === "%" && value >= 0 && value <= 100 ? value : null;
}
function formatValue(value, kind) {
  if (value === null) return "—";
  if (kind === "power") return Math.abs(value) >= 1e3 ? `${(value / 1e3).toFixed(2)} kW` : `${Math.round(value)} W`;
  return kind === "soc" ? `${value.toFixed(1)}%` : `${value.toFixed(2)} kWh`;
}
function isDay(hass) {
  return hass?.states?.["sun.sun"]?.state !== "below_horizon";
}
function selectImage(imagesConfig, day, weather) {
  return imagesConfig.weather_images?.[`${weather}-${day ? "day" : "night"}`] || !day && imagesConfig.image_night || imagesConfig.image || "";
}
function equipmentImage(item, config, hass) {
  const day = isDay(hass), weather = hass?.states?.[config.weather_entity]?.state;
  const selected = hass?.states?.[item.vehicle_pack_entity]?.state ?? item.vehicle_pack;
  const pack = config.vehicle_packs.find((entry) => entry.id === selected) ?? config.vehicle_packs.find((entry) => entry.id === item.vehicle_pack);
  return item.type === "vehicle" && pack && selectImage(pack, day, weather) || selectImage(item, day, weather) || EQUIPMENT_IMAGES[item.type] || "";
}
function isVisible(item, hass) {
  return !item.visible_entity || hass?.states?.[item.visible_entity]?.state === "on";
}

// src/pack-catalog.js
var DEFAULT_CATALOG_URL = "/local/image/solar-packs/catalog.json";
function catalogUrl(url = DEFAULT_CATALOG_URL) {
  imageUrl(url);
  if (typeof url !== "string" || !/^\/local\/[^?#\\]+\.json$/.test(url) || url.split("/").includes("..")) {
    throw new Error("Pack catalogue must be a same-origin /local/… .json URL");
  }
  return url;
}
function normaliseCatalog(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.packs) || input.packs.length > 200) {
    throw new Error("Catalogue must have version: 1 and a packs list (maximum 200)");
  }
  const ids = /* @__PURE__ */ new Set();
  return input.packs.map((entry) => {
    if (!entry || !/^[a-z][a-z0-9_-]*$/.test(entry.id ?? "") || ids.has(entry.id)) throw new Error("Invalid or duplicate catalogue pack ID");
    ids.add(entry.id);
    if (!["house", "car"].includes(entry.kind)) throw new Error("Pack kind must be house or car");
    if (typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 120) throw new Error("Pack needs a short display name");
    imageUrl(entry.directory);
    if (!entry.directory?.startsWith("/local/") || !entry.directory.endsWith("/") || entry.directory.split("/").includes("..")) {
      throw new Error("Pack directory must be a /local/ URL ending with /");
    }
    const layout = entry.layout ?? "flat", format = entry.format ?? "webp", frame = entry.frame ?? "cropped";
    if (!["flat", "day-night"].includes(layout)) throw new Error("Unknown catalogue naming layout");
    if (!["webp", "png", "jpg", "avif"].includes(format)) throw new Error("Unknown catalogue image format");
    if (!["cropped", "canvas"].includes(frame)) throw new Error("Unknown catalogue vehicle frame");
    return { id: entry.id, kind: entry.kind, name: entry.name, directory: entry.directory, layout, format, frame };
  });
}
async function loadCatalog(url, fetcher = fetch) {
  const response = await fetcher(catalogUrl(url), {
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(1e4)
  });
  if (!response.ok) throw new Error(`Catalogue request failed (${response.status}). Create catalog.json using the instructions below.`);
  const length = Number(response.headers?.get("content-length"));
  if (length > 262144) throw new Error("Catalogue exceeds 256 KiB");
  const body = await response.text();
  if (body.length > 262144) throw new Error("Catalogue exceeds 256 KiB");
  return normaliseCatalog(JSON.parse(body));
}
function applyCatalogPack(config, entry) {
  const [pack] = normaliseCatalog({ version: 1, packs: [entry] });
  const next = JSON.parse(JSON.stringify(config));
  if (pack.kind === "house") {
    next.scene = {
      ...next.scene,
      image: "",
      image_night: "",
      weather_images: {},
      weather_directory: pack.directory,
      weather_layout: pack.layout,
      weather_extension: pack.format
    };
  } else {
    next.car_image = "";
    next.car_image_night = "";
    next.vehicle_image_directory = pack.directory;
    next.vehicle_image_layout = pack.layout;
    next.vehicle_image_extension = pack.format;
    next.vehicle_frame = pack.frame;
  }
  return next;
}

// src/auto-routing.js
function sceneElementBox(element, planeRect, scene, contentOnly = false) {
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
    height: (bottom - top) * scene.height / planeRect.height
  };
}
var mid = (box) => [box.x + box.width / 2, box.y + box.height / 2];
var same = (a, b) => Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3;
var distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
var inflate = (b, gap) => ({ x: b.x - gap, y: b.y - gap, width: b.width + 2 * gap, height: b.height + 2 * gap });
var inside = ([x, y], b) => x > b.x + 1e-3 && x < b.x + b.width - 1e-3 && y > b.y + 1e-3 && y < b.y + b.height - 1e-3;
var blocked = (a, b, boxes) => boxes.some((r) => {
  if (inside(a, r) || inside(b, r)) return true;
  return a[0] === b[0] ? a[0] > r.x + 1e-3 && a[0] < r.x + r.width - 1e-3 && Math.max(a[1], b[1]) > r.y + 1e-3 && Math.min(a[1], b[1]) < r.y + r.height - 1e-3 : a[1] > r.y + 1e-3 && a[1] < r.y + r.height - 1e-3 && Math.max(a[0], b[0]) > r.x + 1e-3 && Math.min(a[0], b[0]) < r.x + r.width - 1e-3;
});
function simplify(points) {
  const result = [];
  for (const point of points) {
    if (result.length && same(result.at(-1), point)) continue;
    while (result.length > 1) {
      const a = result.at(-2), b = result.at(-1);
      if ((a[0] === b[0] && b[0] === point[0] || a[1] === b[1] && b[1] === point[1]) && distance(a, b) + distance(b, point) === distance(a, point)) result.pop();
      else break;
    }
    result.push(point);
  }
  return result;
}
function routePath(points) {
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
    [[x, box.y + box.height], [x, box.y + box.height + gap]]
  ];
}
function gridRoute(start, end, boxes) {
  const xs = [.../* @__PURE__ */ new Set([start[0], end[0], ...boxes.flatMap((b) => [b.x, b.x + b.width])])].sort((a, b) => a - b);
  const ys = [.../* @__PURE__ */ new Set([start[1], end[1], ...boxes.flatMap((b) => [b.y, b.y + b.height])])].sort((a, b) => a - b);
  const key = (x, y, axis) => `${x},${y},${axis}`;
  const first = { x: xs.indexOf(start[0]), y: ys.indexOf(start[1]), axis: "", cost: 0, points: [start] };
  const queue = [first], best = /* @__PURE__ */ new Map();
  while (queue.length) {
    queue.sort((a2, b) => b.cost - a2.cost);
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
function autoRoute(from, to, obstacles = [], gap = 12) {
  if (from.width && from.height && to.width && to.height && from.x < to.x + to.width && from.x + from.width > to.x && from.y < to.y + to.height && from.y + from.height > to.y) return null;
  const boxes = [.../* @__PURE__ */ new Set([from, to, ...obstacles])].map((b) => inflate(b, gap));
  let best;
  for (const [start, a] of ports(from, gap)) {
    if (blocked(start, a, [to, ...obstacles.filter((box) => box !== from && box !== to)])) continue;
    for (const [end, b] of ports(to, gap)) {
      if (blocked(b, end, [from, ...obstacles.filter((box) => box !== from && box !== to)])) continue;
      const path2 = gridRoute(a, b, boxes);
      if (!path2) continue;
      const cost = path2.cost + distance(start, a) + distance(b, end);
      if (!best || cost < best.cost) best = { points: simplify([start, ...path2.points, end]), cost };
    }
  }
  return best?.points ?? null;
}
var pointBox = ([x, y]) => ({ x, y, width: 0, height: 0 });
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
function automaticScene(layout, measured = {}, options = {}) {
  const art = layout.ARTWORK["charger_day.png"];
  const boxes = {
    inverter: layout.EQUIPMENT.inverter,
    battery: layout.EQUIPMENT.battery,
    charger: { x: art.at[0], y: layout.PHOTO.top + art.at[1], width: art.size[0], height: art.size[1] },
    vehicle: layout.vehicle ?? { x: layout.CAR_FRAME.at[0], y: layout.PHOTO.top + layout.CAR_FRAME.at[1], width: layout.CAR_FRAME.size[0], height: layout.CAR_FRAME.size[1] }
  };
  for (const kind of ["pv", "home", "grid"]) {
    const [x, y, edge] = layout.READINGS[kind];
    boxes[kind] = { x, y: edge === "bottom" ? y - 65 : y, width: 120, height: 65 };
  }
  Object.assign(boxes, measured);
  const inverter = boxes.inverter;
  if (options.battery === false) delete boxes.battery;
  if (options.vehicle === false) delete boxes.vehicle;
  const centre = mid(inverter);
  const left = mid(boxes.home)[0] < centre[0];
  let junction = [left ? inverter.x - 45 : inverter.x + inverter.width + 45, centre[1]];
  const obstacles = Object.values(boxes);
  for (const candidate of [junction, [centre[0], inverter.y - 45], [centre[0], inverter.y + inverter.height + 45]]) {
    if (!obstacles.some((b) => inside(candidate, inflate(b, 12)))) {
      junction = candidate;
      break;
    }
  }
  const flows = {}, warnings = [];
  const wire = (id, from, to) => {
    const points = autoRoute(from, to, obstacles);
    if (!points) {
      warnings.push(id);
      flows[id] = "M0 0 L0 0";
      return null;
    }
    flows[id] = routePath(points);
    return points;
  };
  const solar = wire("solarFlow", boxes.pv, inverter);
  if (solar) {
    const [first, last] = split(solar);
    flows.solarFlow = routePath(first);
    flows.solarLink = routePath(last);
  } else flows.solarLink = "M0 0 L0 0";
  const gateway = pointBox(junction);
  wire("inverterFlow", inverter, gateway);
  wire("homeFlow", gateway, boxes.home);
  wire("gridFlow", gateway, boxes.grid);
  if (boxes.battery) wire("batteryFlow", inverter, boxes.battery);
  wire("acFlow", gateway, boxes.charger);
  if (boxes.vehicle) wire("carChargeFlow", boxes.charger, boxes.vehicle);
  const leaders = Array(4).fill("M0 0 L0 0");
  if (boxes.battery && measured.batteryLabel) {
    const points = autoRoute(boxes.battery, measured.batteryLabel, obstacles);
    if (points) leaders[2] = routePath(points);
  }
  return { flows, leaders, warnings };
}

// src/restored-config.js
var clone = (value) => JSON.parse(JSON.stringify(value));
var object2 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var finite = (value, min, max, label) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${label} must be a number from ${min} to ${max}`);
  }
  return value;
};
var path = (value) => {
  if (typeof value !== "string" || !/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\s-]+$/.test(value) || value.length > 4e3) {
    throw new Error("Routes must contain only SVG path commands and numeric coordinates");
  }
  return value;
};
var entity2 = (value, label) => {
  if (!value) return "";
  if (typeof value !== "string" || !/^[a-z_]+\.[a-z0-9_]+$/.test(value)) throw new Error(`${label} must be an entity ID`);
  return value;
};
function imageSettings(value = {}) {
  if (!object2(value)) throw new Error("Image settings must be a mapping");
  const result = { ...value, image: imageUrl(value.image), image_night: imageUrl(value.image_night), weather_images: {} };
  if (value.weather_images !== void 0 && !object2(value.weather_images)) throw new Error("weather_images must be a mapping");
  for (const [key, url] of Object.entries(value.weather_images ?? {})) {
    if (!/^[a-z-]+-(day|night)$/.test(key)) throw new Error("Weather image keys must look like rainy-day");
    result.weather_images[key] = imageUrl(url);
  }
  if (value.weather_directory) {
    result.weather_directory = imageUrl(value.weather_directory);
    if (!result.weather_directory.endsWith("/")) throw new Error("weather_directory must end with /");
  }
  if (value.weather_extension !== void 0 && !["webp", "png", "avif", "jpg"].includes(value.weather_extension)) {
    throw new Error("Unsupported weather image extension");
  }
  if (value.weather_layout !== void 0 && !["flat", "day-night"].includes(value.weather_layout)) {
    throw new Error("weather_layout must be flat or day-night");
  }
  return result;
}
function normaliseRestored(input = {}) {
  if (!object2(input)) throw new Error("Configuration must be a mapping");
  if (input.schema_version !== void 0 && input.schema_version !== 2) {
    throw new Error("This restored card uses schema_version: 2. See docs/configuration.md to migrate the prototype.");
  }
  const scene = imageSettings(input.scene);
  scene.image_fit = scene.image_fit ?? "fill";
  if (!["fill", "fit"].includes(scene.image_fit)) throw new Error("scene.image_fit must be fill or fit");
  if (input.entities !== void 0 && !object2(input.entities)) throw new Error("entities must be a mapping");
  const entities = {};
  for (const [key, value] of Object.entries(input.entities ?? {})) {
    if (!Object.hasOwn(DEFAULT_ENTITIES, key)) throw new Error(`Unknown entity key: ${key}`);
    entities[key] = value === false || value === null ? false : entity2(value, key);
  }
  const extras = normaliseConfig({
    equipment: input.equipment,
    connections: input.connections,
    vehicle_packs: input.vehicle_packs
  });
  const config = {
    ...input,
    type: "custom:customisable-solar-card",
    schema_version: 2,
    title: input.title ?? "Power",
    name: input.name ?? "",
    entities,
    scene,
    equipment: extras.equipment,
    connections: extras.connections,
    vehicle_packs: extras.vehicle_packs,
    vehicle_artwork_entity: entity2(input.vehicle_artwork_entity, "vehicle_artwork_entity"),
    car_plugged_entity: entity2(input.car_plugged_entity, "car_plugged_entity"),
    image_pack_catalog: catalogUrl(input.image_pack_catalog || void 0)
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
  if (scene.hide_native_flows !== void 0 && typeof scene.hide_native_flows !== "boolean") throw new Error("hide_native_flows must be boolean");
  if (scene.auto_routes !== void 0 && typeof scene.auto_routes !== "boolean") throw new Error("auto_routes must be boolean");
  if (scene.replace_equipment !== void 0 && typeof scene.replace_equipment !== "boolean") throw new Error("replace_equipment must be boolean");
  makeLayout(scene);
  return config;
}
function makeLayout(scene = {}) {
  const layout = clone(BASE_LAYOUT);
  if (scene.photo !== void 0) {
    if (!object2(scene.photo)) throw new Error("scene.photo must be a mapping");
    for (const [key, value] of Object.entries(scene.photo)) {
      if (!["width", "height", "top", "bottom", "bleed"].includes(key)) throw new Error(`Unknown photo field ${key}`);
      layout.PHOTO[key] = finite(value, ["width", "height"].includes(key) ? 1 : 0, 1e4, `photo.${key}`);
    }
    layout.SCENE.width = layout.PHOTO.width;
    layout.SCENE.height = layout.PHOTO.top + layout.PHOTO.height + layout.PHOTO.bottom;
    layout.SCENE.keep = layout.SCENE.keepNarrow = [0, layout.PHOTO.width];
  }
  if (scene.flows !== void 0) {
    if (!object2(scene.flows)) throw new Error("scene.flows must be a mapping");
    for (const [key, value] of Object.entries(scene.flows)) {
      if (!Object.hasOwn(layout.FLOWS, key)) throw new Error(`Unknown native flow ${key}`);
      layout.FLOWS[key] = path(value);
    }
  }
  if (scene.leaders !== void 0) {
    if (!Array.isArray(scene.leaders) || scene.leaders.length !== 4) throw new Error("scene.leaders must contain four paths");
    layout.LEADERS = scene.leaders.map(path);
  }
  if (scene.readings !== void 0) {
    if (!object2(scene.readings)) throw new Error("scene.readings must be a mapping");
    for (const [key, value] of Object.entries(scene.readings)) {
      if (!["pv", "home", "battery", "grid"].includes(key)) throw new Error(`Unknown reading ${key}`);
      if (!Array.isArray(value) || value.length !== 3 || !["top", "bottom"].includes(value[2])) throw new Error(`${key} must be [x, y, top/bottom]`);
      layout.READINGS[key] = [finite(value[0], 0, layout.SCENE.width, key), finite(value[1], 0, layout.SCENE.height, key), value[2]];
    }
  }
  for (const key of ["inverter", "battery", "charger", "vehicle", "charger_label"]) {
    if (scene[key] === void 0) continue;
    const box = scene[key];
    if (!object2(box)) throw new Error(`scene.${key} must be a mapping`);
    const bounds = {};
    for (const field of ["x", "y", "width", "height"]) {
      if (box[field] !== void 0) bounds[field] = finite(box[field], ["width", "height"].includes(field) ? 1 : 0, 1e4, `${key}.${field}`);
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
var CONDITIONS = /* @__PURE__ */ new Set(["cloudy", "drizzle", "exceptional", "fog", "hail", "lightning", "lightning-rainy", "partlycloudy", "pouring", "rainy", "snowy", "snowy-rainy", "windy", "windy-variant"]);
function weatherFile(condition, day) {
  const state = typeof condition === "string" ? condition.trim().toLowerCase() : "";
  return state === "sunny" || state === "clear-night" ? day ? "sunny-day" : "clear-night" : `${CONDITIONS.has(state) ? state : "cloudy"}-${day ? "day" : "night"}`;
}
function houseImage(scene, condition, day) {
  const explicit = selectImage(scene, day, condition);
  if (explicit) return explicit;
  return packImage(scene.weather_directory, condition, day, scene.weather_layout, scene.weather_extension ?? "webp");
}
function packImage(directory, condition, day, layout = "flat", extension = "png") {
  if (!directory) return "";
  const file = weatherFile(condition, day);
  const name = layout === "day-night" ? `${day ? "day" : "night"}/${!day && file === "clear-night" ? "clear-night" : file.replace(/-(day|night)$/, "")}` : file;
  return `${directory}${name}.${extension}`;
}
var ENTITY_KEYS = Object.keys(DEFAULT_ENTITIES);

// src/restored-card.js
var ns = "http://www.w3.org/2000/svg";
var safeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
var RestoredSolarCard = class extends SigenergyFlowCard {
  static getStubConfig() {
    return { schema_version: 2, title: "Power", name: "", scene: {}, entities: {}, equipment: [], connections: [], vehicle_packs: [] };
  }
  static getConfigElement() {
    return document.createElement("customisable-solar-card-editor");
  }
  getGridOptions() {
    return { columns: "full", rows: "auto", min_columns: 6 };
  }
  setConfig(input) {
    const config = normaliseRestored(input);
    this._sourceConfig = config;
    this._automaticSignature = null;
    this._automaticGeometry = null;
    this._layout = makeLayout(config.scene);
    const native = {
      ...config,
      garage: "single",
      title: safeHtml(config.title),
      name: safeHtml(config.name)
    };
    if (config.pv_strings) native.pv_strings = config.pv_strings.map((item) => typeof item === "string" ? safeHtml(item) : { ...item, name: safeHtml(item.name ?? "") });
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
    const pack = config.vehicle_packs.find((item) => item.id === selected) ?? config.vehicle_packs.find((item) => item.id === config.vehicle_pack);
    if (pack) return equipmentImage(
      { type: "vehicle", vehicle_pack: pack.id },
      { ...config, weather_entity: this._ent("weather") },
      this._hass
    );
    if (config.vehicle_artwork_directory && typeof selected === "string" && selected.trim() && !["unknown", "unavailable", ".", ".."].includes(selected) && !/[\\/]/.test(selected)) {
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
    const defaults = canvas ? { x: 0, y: 0, width: this._layout.SCENE.width, height: this._layout.SCENE.height } : { x: this._layout.CAR_FRAME.at[0], y: this._layout.PHOTO.top + this._layout.CAR_FRAME.at[1], width: this._layout.CAR_FRAME.size[0], height: this._layout.CAR_FRAME.size[1] };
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
        x,
        y,
        width: item.width * width / 100,
        height: item.height * height / 100,
        preserveAspectRatio: "xMidYMid meet",
        transform: `rotate(${item.rotation} ${item.x * width / 100} ${item.y * height / 100})`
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
      if (label.x !== void 0) el.style.left = `${label.x / this._layout.SCENE.width * 100}%`;
      if (label.y !== void 0) el.style.top = `${label.y / this._layout.SCENE.height * 100}%`;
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
      if (item && item.customPath !== d) {
        item.length = 0;
        item.customPath = d;
        this._cycle = null;
      }
    }
    for (const [id, reading] of Object.entries(scene.readings ?? {})) {
      const el = id === "pv" || id === "home" ? this._id(`${id}Button`)?.closest(".lead") : this.root.querySelector(id === "battery" ? ".lower>.node:first-child" : ".lower>.node+.node");
      if (el) {
        el.style.top = "";
        el.style.bottom = "";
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
      ["pv", this._id("pvButton")],
      ["home", this._id("homeButton")],
      ["grid", this._id("gridButton")?.closest(".node")],
      ["batteryLabel", this._id("battery")?.closest(".node")],
      ["inverter", this._id("localInverterArt")],
      ["battery", this._id("localBatteryArt")]
    ]) {
      const bounds = box(element, key === "grid" || key === "batteryLabel");
      if (bounds) measured[key] = bounds;
    }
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
      if (item) {
        item.length = 0;
        item.customPath = d;
      }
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
      this._flow(id, watts === null || Math.abs(watts * line.multiplier) <= line.threshold ? null : watts * line.multiplier / 1e3);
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
};
if (!customElements.get("customisable-solar-card")) customElements.define("customisable-solar-card", RestoredSolarCard);

// src/image-pack-help.js
var PACK_FILENAMES = [
  "sunny-day.webp",
  "clear-night.webp",
  ...[
    "cloudy",
    "drizzle",
    "exceptional",
    "fog",
    "hail",
    "lightning",
    "lightning-rainy",
    "partlycloudy",
    "pouring",
    "rainy",
    "snowy",
    "snowy-rainy",
    "windy",
    "windy-variant"
  ].flatMap((condition) => [`${condition}-day.webp`, `${condition}-night.webp`])
];
var STORAGE_GUIDE = `Recommended standard for NEW packs:
• House files: config/www/image/solar-packs/houses/<pack-name>/
• Car files: config/www/image/solar-packs/cars/<pack-name>/
• In this mounted environment config/ is /homeassistant/.
• Corresponding URLs: /local/image/solar-packs/houses/<pack-name>/ and /local/image/solar-packs/cars/<pack-name>/
• Use one flat folder, genuine .webp files, lowercase hyphenated names.
• House: 1676 × 941 pixels for the current scene preset, same camera/composition in every image.
• Car: tightly cropped 1024 × 1024 transparent artwork; choose Cropped vehicle and position it separately.
• Existing PNG/JPG packs and day/night subfolders remain supported—do not just rename their extensions.
• Register packs in config/www/image/solar-packs/catalog.json, then press Load/refresh installed packs.
• The catalogue is a list you maintain, not an unrestricted filesystem browser. A catalogue entry can reference a legacy folder elsewhere under www/.
• Upload/extract files manually; do not put packs inside the card's software folder or a Git repository.
• Files in www/ are publicly reachable through /local/; remove identifying people, addresses and number plates.
• New house/car choices do not reposition equipment or energy lines and do not force vehicle visibility.
• Your photo is not uploaded to an LLM by this card. Copy a prompt below and submit a photo yourself only if you choose.`;
var files = PACK_FILENAMES.join("\n");
var HOUSE_IMAGE_PROMPT = `I want a house artwork pack for a Home Assistant solar dashboard. I am supplying a photograph of my house as a reference. Please edit that reference, rather than invent a different building.

First create ONE clean sunny-day reference image for my approval. Preserve the exact architecture, windows, roof, driveway, perspective, camera position, framing and visible roof-mounted solar panels. Do not add new rooms, windows, garages or equipment. Remove people, readable house numbers/addresses, licence plates and ALL vehicles. Leave the vehicle parking area empty. Remove wall-mounted inverter/battery/charger equipment that the dashboard will draw separately. Do not add text, labels, watermarks, readings or energy-flow lines.

Target canvas: 1676 × 941 pixels, photorealistic. If your tools cannot produce that size directly, use a consistent 16:9 master; resize/crop the approved master ONCE, then keep that composition for every variant. Do not shift, warp, zoom or regenerate the building between images.

After I approve the reference, make day/night and weather EDITS of that SAME image. Geometry and every object must remain pixel-aligned. Change only lighting, sky and plausible weather effects. Night versions should have consistent warm window/porch lighting. Keep equipment/label areas legible, even in rain, fog and snow. 'exceptional' should be an unusual dramatic sky without damaging or changing the house. 'windy-variant' is a second windy treatment, not a different camera angle.

Export separate image files, NOT a contact sheet or a collage. Preferred format: actual WebP, high quality, same dimensions in every file. If genuine WebP encoding is unavailable, provide actual PNGs and clearly state that they need conversion using an image tool—do not merely rename PNG/JPG bytes to .webp.

Use exactly these final WebP filenames after genuine conversion:
${files}

If you can create downloadable files/ZIPs, package the individual files in one flat folder with those names. If not, say so and generate individual variants in manageable batches; do not claim to have produced a ZIP or files you cannot attach. Start with the single sunny-day reference and wait for approval.`;
var CAR_IMAGE_PROMPT = `Create a matching CAR-ONLY artwork pack for a Home Assistant solar dashboard. I will provide a vehicle reference photo, and optionally a house image for perspective/lighting guidance. Preserve the actual vehicle model, colour, proportions and identifying design features.

First produce ONE sunny-day vehicle reference for approval. Use a rear three-quarter view suitable for a driveway scene (or the specific view I request). The house is a perspective reference ONLY: do not draw any house, driveway, sky, scenery, people, charger, cables, text or energy lines. Use genuine alpha transparency outside the car; do not draw a checkerboard to imitate transparency. Remove readable licence-plate text. A subtle contact shadow may be included on transparent pixels, without an opaque rectangular background.

Use a 1024 × 1024 canvas and tightly cropped car composition with a small transparent margin. Keep exactly the same vehicle position, scale, orientation and bounding box in every variant. Generate lighting/weather EDITS of the approved reference, not differently positioned cars. Restrict weather effects to the vehicle/reflections: do not fill the transparent background with rain, fog or snow. Keep the full canvas size identical for all variants.

Export separate high-quality WebP images with alpha transparency, NOT a contact sheet. If your tool cannot genuinely encode transparent WebP, output real transparent PNGs and state that a proper image conversion is required. Never rename a file extension to pretend conversion. If alpha transparency is unavailable, tell me before generating a fake background.

Use exactly these final WebP filenames after genuine conversion:
${files}

If supported, provide the files in a ZIP containing a single flat folder. If not, explain the limitation and generate manageable batches; do not claim to attach files you cannot create. The dashboard will use Cropped vehicle alignment; I will position the car separately. Start with the single sunny-day reference and wait for approval.`;

// src/editor-geometry.js
function primaryEquipmentBox(scene, kind) {
  const layout = makeLayout(scene);
  const box = kind === "charger" ? {
    x: layout.ARTWORK["charger_day.png"].at[0],
    y: layout.PHOTO.top + layout.ARTWORK["charger_day.png"].at[1],
    width: layout.ARTWORK["charger_day.png"].size[0],
    height: layout.ARTWORK["charger_day.png"].size[1]
  } : layout.EQUIPMENT[kind];
  return {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    image: scene[kind]?.image ?? ""
  };
}
function updatePrimaryEquipment(config, kind, fields) {
  return {
    ...config,
    scene: { ...config.scene, [kind]: { ...config.scene[kind], ...fields } }
  };
}
function primaryLabel(scene, kind) {
  const layout = makeLayout(scene);
  if (kind === "charger") return { x: layout.charger_label?.x ?? 1256, y: layout.charger_label?.y ?? 710 };
  const [x, y, edge] = layout.READINGS[kind];
  return { x, y, edge };
}
function updatePrimaryLabel(config, kind, fields) {
  if (kind === "charger") return {
    ...config,
    scene: { ...config.scene, charger_label: { ...config.scene.charger_label, x: fields.x, y: fields.y } }
  };
  return {
    ...config,
    scene: { ...config.scene, readings: { ...config.scene.readings, [kind]: [fields.x, fields.y, fields.edge] } }
  };
}
var extraLabel = (item) => ({ label_x: item.label_x ?? item.x, label_y: item.label_y ?? item.y + item.height / 2 });
var NATIVE_ROUTES = {
  solarFlow: "Solar — first segment",
  solarLink: "Solar — inverter link",
  inverterFlow: "Inverter — gateway",
  batteryFlow: "Battery link",
  homeFlow: "Home",
  gridFlow: "Grid",
  acFlow: "Car charger",
  carChargeFlow: "Charger — vehicle",
  "leader:0": "Solar label leader",
  "leader:1": "Home label leader",
  "leader:2": "Battery label leader",
  "leader:3": "Grid label leader"
};
function nativeRoute(scene, id) {
  const layout = makeLayout(scene);
  return id.startsWith("leader:") ? layout.LEADERS[Number(id.slice(7))] : layout.FLOWS[id];
}
function pointsPath(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > 102) throw new Error("A route needs 2–102 points");
  return points.map((point, index) => {
    if (!Array.isArray(point) || point.length !== 2 || point.some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1e4)) {
      throw new Error("Route points must contain finite non-negative numeric x/y coordinates");
    }
    return `${index ? "L" : "M"}${Math.round(point[0] * 1e3) / 1e3} ${Math.round(point[1] * 1e3) / 1e3}`;
  }).join(" ");
}
function straightPoints(d) {
  const token = /[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
  const tokens = d.match(token);
  if (!tokens || d.replace(token, "").replace(/[\s,]/g, "")) return null;
  let index = 0, command, x = 0, y = 0;
  const points = [];
  while (index < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[index])) command = tokens[index++];
    if (!command || !/^[MLHVmlhv]$/.test(command) || !points.length && !/^[Mm]$/.test(command)) return null;
    if (/^[Mm]$/.test(command) && points.length) return null;
    const count = /^[HhVv]$/.test(command) ? 1 : 2;
    const values = tokens.slice(index, index + count);
    if (values.length !== count || values.some((value) => /^[a-zA-Z]$/.test(value))) return null;
    const numbers = values.map(Number);
    if (numbers.some((value) => !Number.isFinite(value))) return null;
    const relative = command === command.toLowerCase();
    if (/^[Hh]$/.test(command)) x = numbers[0] + (relative ? x : 0);
    else if (/^[Vv]$/.test(command)) y = numbers[0] + (relative ? y : 0);
    else {
      x = numbers[0] + (relative ? x : 0);
      y = numbers[1] + (relative ? y : 0);
    }
    points.push([x, y]);
    index += count;
    if (/^[Mm]$/.test(command)) command = relative ? "l" : "L";
  }
  return points.length >= 2 ? points : null;
}
function updateNativeRoute(config, id, points) {
  if (!Object.hasOwn(NATIVE_ROUTES, id)) throw new Error("Unknown native route");
  const d = pointsPath(points);
  if (id.startsWith("leader:")) {
    const leaders = [...makeLayout(config.scene).LEADERS];
    leaders[Number(id.slice(7))] = d;
    return { ...config, scene: { ...config.scene, leaders } };
  }
  return { ...config, scene: { ...config.scene, flows: { ...config.scene.flows, [id]: d } } };
}
function connectionPoints(config, id) {
  const line = config.connections.find((item) => item.id === id);
  if (!line) throw new Error("Unknown extra connection");
  const from = config.equipment.find((item) => item.id === line.from), to = config.equipment.find((item) => item.id === line.to);
  return [line.start ?? [from.x, from.y], ...line.points, line.end ?? [to.x, to.y]].map((point) => [...point]);
}
function updateConnectionPoints(config, id, points) {
  pointsPath(points);
  if (points.some((point) => point.some((value) => value > 100))) throw new Error("Extra connection coordinates are percentages, 0–100");
  if (!config.connections.some((line) => line.id === id)) throw new Error("Unknown extra connection");
  return {
    ...config,
    connections: config.connections.map((line) => line.id === id ? {
      ...line,
      start: [...points[0]],
      end: [...points.at(-1)],
      points: points.slice(1, -1).map((point) => [...point])
    } : line)
  };
}
function layoutPrompt(config) {
  const layout = makeLayout(config.scene);
  const scene = {
    ...config.scene,
    photo: layout.PHOTO,
    inverter: primaryEquipmentBox(config.scene, "inverter"),
    battery: primaryEquipmentBox(config.scene, "battery"),
    charger: primaryEquipmentBox(config.scene, "charger"),
    readings: Object.fromEntries(["pv", "home", "battery", "grid"].map((key) => [key, layout.READINGS[key]])),
    flows: layout.FLOWS,
    leaders: layout.LEADERS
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

// src/restored-editor.js
var clone2 = (value) => JSON.parse(JSON.stringify(value));
var text2 = (name, label = name, multiline = false) => ({ name, label, selector: { text: { multiline } } });
var entity3 = (name, label = name) => ({ name, label, selector: { entity: {} } });
var number2 = (name, min, max) => ({ name, selector: { number: { min, max, step: 0.1, mode: "box" } } });
var choice = (name, label, options) => ({ name, label, selector: { select: { options, mode: "dropdown" } } });
var RestoredEditor = class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._forms = [];
  }
  setConfig(config) {
    if (this._config && JSON.stringify(this._config) === JSON.stringify(config)) return;
    this._config = clone2(normaliseRestored(config));
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    for (const form of this._forms) form.hass = hass;
  }
  async connectedCallback() {
    try {
      const helpers = await window.loadCardHelpers?.();
      await helpers?.createCardElement({ type: "tile", entity: "sun.sun" })?.constructor.getConfigElement?.();
    } catch {
    }
    if (this.isConnected) this._loadCatalogue();
  }
  _commit(config) {
    try {
      this._config = clone2(normaliseRestored(config));
      this._error.textContent = "";
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: clone2(this._config) } }));
      return true;
    } catch (error) {
      this._error.textContent = error.message;
      return false;
    }
  }
  _section(name, open = false) {
    const section = document.createElement("details"), heading = document.createElement("summary");
    heading.textContent = name;
    section.open = open;
    section.append(heading);
    this.shadowRoot.append(section);
    return section;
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
        if (this._commit(update(event.detail.value))) {
          form.data = event.detail.value;
          this._syncForms(form);
        }
      } catch (error) {
        this._error.textContent = error.message;
      }
    });
    parent.append(form);
    this._forms.push(form);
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
          ...item,
          ...Object.fromEntries(Object.entries(item.entities).map(([key, value]) => [`entity_${key}`, value]))
        };
      }
    }
    if (this._routePanel && !this._routePanel.contains(this.shadowRoot.activeElement)) this._renderRoutePanel();
  }
  _routeData() {
    const selected = this._routeId ?? "native:solarFlow";
    if (selected.startsWith("extra:")) {
      const id2 = selected.slice(6);
      if (!this._config.connections.some((line) => line.id === id2)) {
        this._routeId = "native:solarFlow";
        return this._routeData();
      }
      return { extra: true, id: id2, points: connectionPoints(this._config, id2) };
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
    } catch (error) {
      this._error.textContent = error.message;
      return false;
    }
  }
  _drawRoutePreview() {
    if (!this._routePreviewPath) return;
    const route = this._routeData(), layout = makeLayout(this._config.scene);
    const d = route.extra ? pointsPath(route.points.map(([x, y]) => [x * layout.SCENE.width / 100, y * layout.SCENE.height / 100])) : route.d;
    this._routePreviewPath.setAttribute("d", d);
  }
  _renderRoutePanel() {
    if (!this._routePanel) return;
    const panel = this._routePanel;
    panel.replaceChildren();
    const heading = document.createElement("summary");
    heading.textContent = "Energy lines — coordinates and waypoints";
    panel.append(heading);
    const help = document.createElement("p");
    help.textContent = this._config.scene.auto_routes ? "Automatic routing is on: main lines follow the equipment edges and existing Solar, Home and Grid markers. Move the equipment/markers in their position forms and the card recalculates the lines. Saved manual paths are retained but not used until you turn automatic routing off. Extra links with manual waypoints keep those overrides." : "Choose a line. Main routes and label leaders use scene coordinates; extra device links use percentages. Enable Automatic power lines to attach endpoints to equipment and markers. Curves remain unchanged until you explicitly convert them. The diagram previews the selected line; HA's card preview shows it over the house.";
    panel.append(help);
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Energy line");
    const options = [
      ...Object.entries(NATIVE_ROUTES).map(([id, label]) => [`native:${id}`, label]),
      ...this._config.connections.map((line) => [`extra:${line.id}`, `Extra: ${line.id} (${line.from} → ${line.to})`])
    ];
    for (const [id, label] of options) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = label;
      select.append(option);
    }
    this._routeData();
    select.value = this._routeId ?? "native:solarFlow";
    select.addEventListener("change", () => {
      this._routeId = select.value;
      this._renderRoutePanel();
    });
    panel.append(select);
    const route = this._routeData(), scene = makeLayout(this._config.scene).SCENE;
    const units = document.createElement("p");
    units.textContent = route.extra ? "This link: percentages, x/y 0–100. Explicit endpoints stay fixed when equipment moves." : `This line: scene coordinates, ${scene.width} wide × ${scene.height} high.`;
    panel.append(units);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${scene.width} ${scene.height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Selected energy line preview");
    svg.style.cssText = "display:block;width:100%;height:150px;background:#eef3f5;border:1px solid #9aa;border-radius:6px";
    this._routePreviewPath = document.createElementNS(svg.namespaceURI, "path");
    this._routePreviewPath.setAttribute("fill", "none");
    this._routePreviewPath.setAttribute("stroke", "#008b79");
    this._routePreviewPath.setAttribute("stroke-width", "3");
    this._routePreviewPath.setAttribute("vector-effect", "non-scaling-stroke");
    svg.append(this._routePreviewPath);
    panel.append(svg);
    this._drawRoutePreview();
    if (this._config.scene.auto_routes && !route.extra) return;
    if (!route.points) {
      const note = document.createElement("p");
      note.textContent = "Existing curved/complex SVG route preserved. Coordinate editing is available after conversion. Cancel the card editor to discard an unsaved conversion.";
      panel.append(note);
      this._button(panel, "Convert this curve to editable waypoints", () => {
        try {
          const path2 = document.createElementNS(svg.namespaceURI, "path");
          path2.setAttribute("d", this._routeData().d);
          const length = path2.getTotalLength();
          if (!Number.isFinite(length) || length <= 0) throw new Error("This SVG route cannot be sampled; use Advanced layout.");
          const points = Array.from({ length: 9 }, (_, index) => {
            const point = path2.getPointAtLength(length * index / 8);
            return [point.x, point.y];
          });
          if (this._saveRoute(points)) this._renderRoutePanel();
        } catch (error) {
          this._error.textContent = error.message;
        }
      });
      return;
    }
    const table = document.createElement("table");
    table.style.width = "100%";
    const head = document.createElement("tr");
    for (const value of ["Point", "X", "Y", ""]) {
      const th = document.createElement("th");
      th.textContent = value;
      head.append(th);
    }
    table.append(head);
    route.points.forEach((point, index) => {
      const row = document.createElement("tr"), label = document.createElement("td");
      label.textContent = index === 0 ? "Start" : index === route.points.length - 1 ? "End" : `Waypoint ${index}`;
      row.append(label);
      for (const [axis, axisIndex] of [["X", 0], ["Y", 1]]) {
        const cell = document.createElement("td"), input = document.createElement("input");
        input.type = "number";
        input.step = "any";
        input.min = "0";
        input.max = String(route.extra ? 100 : axisIndex === 0 ? scene.width : scene.height);
        input.value = point[axisIndex];
        input.setAttribute("aria-label", `${label.textContent} ${axis}`);
        input.style.cssText = "box-sizing:border-box;width:100%;min-width:65px";
        input.addEventListener("change", () => {
          if (!input.checkValidity() || !input.value.trim()) {
            this._error.textContent = "Enter a coordinate inside the stated range.";
            return;
          }
          const points = this._routeData().points.map((entry) => [...entry]);
          points[index][axisIndex] = Number(input.value);
          this._saveRoute(points);
        });
        cell.append(input);
        row.append(cell);
      }
      const actions = document.createElement("td");
      if (index > 0 && index < route.points.length - 1) this._button(actions, "Remove", () => {
        const points = this._routeData().points.map((entry) => [...entry]);
        points.splice(index, 1);
        if (this._saveRoute(points)) this._renderRoutePanel();
      });
      row.append(actions);
      table.append(row);
    });
    panel.append(table);
    this._button(panel, "Add waypoint before end", () => {
      const points = this._routeData().points.map((entry) => [...entry]), a = points.at(-2), b = points.at(-1);
      points.splice(points.length - 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      if (this._saveRoute(points)) this._renderRoutePanel();
    });
  }
  _button(parent, label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    parent.append(button);
  }
  _json(title, value, update, help = "", configKey = "") {
    const section = this._section(title);
    if (help) {
      const note = document.createElement("p");
      note.textContent = help;
      section.append(note);
    }
    const form = this._form(
      section,
      [text2("json", "JSON (manual configuration)", true)],
      { json: JSON.stringify(value, null, 2) },
      (data) => update(JSON.parse(data.json))
    );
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
      empty.value = "";
      empty.textContent = "Existing saved selection / choose a pack…";
      select.append(empty);
      const choices = packs.filter((pack) => pack.kind === kind);
      for (const pack of choices) {
        const option = document.createElement("option");
        option.value = pack.id;
        option.textContent = `${pack.name} (${pack.format}, ${pack.layout})`;
        const directory = kind === "house" ? this._config.scene.weather_directory : this._config.vehicle_image_directory;
        option.selected = directory === pack.directory;
        select.append(option);
      }
      select.disabled = !choices.length;
      select.addEventListener("change", () => {
        const pack = choices.find((entry) => entry.id === select.value);
        if (pack && this._commit(applyCatalogPack(this._config, pack))) this._render();
      });
      label.append(select);
      section.append(label);
    }
  }
  _prompt(parent, title, prompt) {
    const currentPrompt = () => typeof prompt === "function" ? prompt() : prompt;
    const label = document.createElement("label");
    label.textContent = title;
    const textarea = document.createElement("textarea");
    textarea.readOnly = true;
    textarea.rows = 9;
    textarea.value = currentPrompt();
    parent.addEventListener("toggle", () => {
      if (parent.open) textarea.value = currentPrompt();
    });
    textarea.setAttribute("aria-label", title);
    label.append(textarea);
    parent.append(label);
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    this._button(parent, `Copy ${title.toLowerCase()}`, async () => {
      textarea.value = currentPrompt();
      try {
        await navigator.clipboard.writeText(textarea.value);
        status.textContent = "Prompt copied.";
      } catch {
        textarea.focus();
        textarea.select();
        status.textContent = "Prompt selected. Copy it using your browser/device.";
      }
    });
    parent.append(status);
  }
  _render() {
    this._forms = [];
    const style = document.createElement("style");
    style.textContent = ":host{display:block}details{padding:12px;border:1px solid var(--divider-color);border-radius:8px;margin:10px 0}summary{font-weight:600;cursor:pointer}button{padding:8px;margin:10px 8px 0 0}.error{color:var(--error-color)}label{display:block;margin:12px 0}select,textarea{box-sizing:border-box;width:100%;padding:8px;margin-top:6px;background:var(--card-background-color,white);color:var(--primary-text-color,black);border:1px solid var(--divider-color,#ccc);border-radius:4px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}";
    const intro = document.createElement("p");
    intro.textContent = "Choose packs and entities, then position equipment, labels and energy-line waypoints. Main layout uses scene coordinates; extra devices use percentages. Saved artwork and legacy settings are preserved.";
    this._error = document.createElement("p");
    this._error.className = "error";
    this._error.setAttribute("role", "alert");
    this.shadowRoot.replaceChildren(style, intro, this._error);
    this._packSection = this._section("Choose an installed image pack", true);
    this._renderPackChooser();
    const instructions = this._section("Image pack storage, standard and AI generation prompts");
    const storage = document.createElement("pre");
    storage.textContent = STORAGE_GUIDE;
    instructions.append(storage);
    const names = document.createElement("pre");
    names.textContent = `Standard filenames (30 variants):
${PACK_FILENAMES.join("\n")}`;
    instructions.append(names);
    const notice = document.createElement("p");
    notice.textContent = "An image generator may not produce exact sizes, aligned variants, alpha or WebP directly. Review a master image first, generate in batches, then verify/convert with a real image tool. This card never uploads photos or runs these prompts.";
    instructions.append(notice);
    this._prompt(instructions, "House generation prompt", HOUSE_IMAGE_PROMPT);
    this._prompt(instructions, "Car generation prompt", CAR_IMAGE_PROMPT);
    const setup = this._section("Image pack catalogue setup");
    const setupHelp = document.createElement("p");
    setupHelp.textContent = "The local catalog.json now includes _instructions and example entries. Add an entry to its packs list after uploading a folder, then refresh the chooser above. JSON does not support comments. The card only reads this catalogue; it never writes image files or changes catalogue entries.";
    setup.append(setupHelp);
    this._form(
      setup,
      [text2("image_pack_catalog", "Catalogue URL")],
      { image_pack_catalog: this._config.image_pack_catalog || DEFAULT_CATALOG_URL },
      (data) => ({ ...this._config, ...data })
    );
    this._form(this._section("Title", true), [
      text2("title"),
      text2("name", "Subtitle (optional)")
    ], {
      title: this._config.title,
      name: this._config.name
    }, (data) => ({ ...this._config, ...data }));
    const picture = this._section("House picture");
    const pictureHelp = document.createElement("p");
    pictureHelp.textContent = "Fill removes borders by cropping the photo to the scene area without stretching. Fit shows the entire photo and may leave borders. Changing this can affect how the house aligns with equipment; artwork files and equipment coordinates are not modified.";
    picture.append(pictureHelp);
    this._form(
      picture,
      [choice("image_fit", "Picture sizing", [
        { value: "fill", label: "Fill — crop edges, no stretching (default)" },
        { value: "fit", label: "Fit — show whole photo, allow borders" }
      ])],
      { image_fit: this._config.scene.image_fit },
      (data) => ({ ...this._config, scene: { ...this._config.scene, image_fit: data.image_fit } })
    );
    for (const [kind, label] of [["inverter", "inverter"], ["battery", "battery"], ["charger", "car charger"]]) {
      const section = this._section(`Main ${label} — image and position`);
      const hint = document.createElement("p");
      hint.textContent = "Primary scene coordinates: x/y are the artwork's top-left, not percentages. Upload optional artwork to config/www/image/solar-packs/equipment/ and enter its /local/image/solar-packs/equipment/ URL. Blank image uses the bundled default. Use Equipment labels and Energy lines below to position readings and cables separately.";
      section.append(hint);
      const form = this._form(
        section,
        [
          text2("image", `${label} image URL (optional)`),
          number2("x", 0, 1e4),
          number2("y", 0, 1e4),
          number2("width", 1, 1e4),
          number2("height", 1, 1e4)
        ],
        primaryEquipmentBox(this._config.scene, kind),
        (data) => updatePrimaryEquipment(this._config, kind, data)
      );
      form._primaryKind = kind;
    }
    const labels = this._section("Equipment labels — main layout");
    const labelHelp = document.createElement("p");
    labelHelp.textContent = "Move Solar, Home, battery/SigenStor, Grid and the charger-reading group independently of their artwork. Coordinates are measured from the scene's top-left. Top/bottom selects the vertical label edge placed at y; charger y is its reading-group centre. In automatic mode the cables follow the equipment and markers.";
    labels.append(labelHelp);
    const bounds = makeLayout(this._config.scene).SCENE;
    for (const [kind, label] of [["pv", "Solar"], ["home", "Home"], ["battery", "Battery / SigenStor"], ["grid", "Grid"], ["charger", "Car charger readings"]]) {
      const title = document.createElement("h4");
      title.textContent = label;
      labels.append(title);
      const form = this._form(
        labels,
        [
          number2("x", 0, bounds.width),
          number2("y", 0, bounds.height),
          ...kind === "charger" ? [] : [choice("edge", "Vertical label anchor", ["top", "bottom"])]
        ],
        primaryLabel(this._config.scene, kind),
        (data) => updatePrimaryLabel(this._config, kind, data)
      );
      form._labelKind = kind;
    }
    const primary = ["pv_power", "home_power", "battery_power", "battery_soc", "battery_capacity", "grid_import_power", "grid_export_power", "ac_charger_power", "ac_charger_state", "weather"];
    for (const [title, keys] of [
      ["Main entity mappings", primary],
      ["History, energy counters and advanced entity mappings", ENTITY_KEYS.filter((key) => !primary.includes(key))]
    ]) {
      const data = Object.fromEntries(keys.filter((key) => typeof this._config.entities[key] === "string").map((key) => [key, this._config.entities[key]]));
      this._form(
        this._section(title, title.startsWith("Main")),
        keys.map((key) => entity3(key)),
        data,
        (value) => ({ ...this._config, entities: { ...this._config.entities, ...value } })
      );
    }
    this._config.equipment.forEach((item, index) => {
      const section = this._section(`Separate equipment: ${item.name} [${item.id}]`);
      const hint = document.createElement("p");
      hint.textContent = "Extra equipment uses percentage coordinates: x/y are its centre. Image URL may reference an uploaded file in /local/image/solar-packs/equipment/. Blank uses the bundled equipment image. Choose this device's own sensors, not plant totals.";
      section.append(hint);
      const equipmentForm = this._form(
        section,
        [
          text2("name"),
          choice("type", "Equipment type", [
            { value: "inverter", label: "Inverter" },
            { value: "battery", label: "Battery" },
            { value: "charger", label: "Car charger" },
            { value: "vehicle", label: "Vehicle (legacy)" },
            { value: "solar", label: "Solar" },
            { value: "grid", label: "Grid" },
            { value: "home", label: "Home" }
          ]),
          text2("image", "Image URL (blank uses equipment default)"),
          number2("x", 0, 100),
          number2("y", 0, 100),
          number2("width", 1, 100),
          number2("height", 1, 100),
          ...Object.entries(DEVICE_FIELDS).map(([key, label]) => entity3(`entity_${key}`, label))
        ],
        { ...item, ...Object.fromEntries(Object.entries(item.entities).map(([key, value]) => [`entity_${key}`, value])) },
        (data) => {
          const next = clone2(this._config), updated = { ...next.equipment[index], ...data, entities: {} };
          for (const key of Object.keys(DEVICE_FIELDS)) {
            updated.entities[key] = data[`entity_${key}`] ?? "";
            delete updated[`entity_${key}`];
          }
          next.equipment[index] = updated;
          return next;
        }
      );
      equipmentForm._extraEquipmentId = item.id;
      const labelTitle = document.createElement("h4");
      labelTitle.textContent = "Independent label position (%)";
      section.append(labelTitle);
      const labelForm = this._form(section, [
        number2("label_x", 0, 100),
        number2("label_y", 0, 100)
      ], extraLabel(item), (data) => {
        const next = clone2(this._config);
        next.equipment[index] = { ...next.equipment[index], label_x: data.label_x, label_y: data.label_y };
        return next;
      });
      labelForm._extraLabelId = item.id;
      this._button(section, "Remove equipment and its extra connections", () => {
        const next = clone2(this._config);
        next.equipment.splice(index, 1);
        next.connections = next.connections.filter((line) => line.from !== item.id && line.to !== item.id);
        if (this._commit(next)) this._render();
      });
    });
    const add = this._section("Add separate equipment");
    for (const [type, label] of [["battery", "battery"], ["inverter", "inverter"], ["charger", "car charger"]]) {
      this._button(add, `Add ${label}`, () => {
        const next = clone2(this._config);
        let n = 1;
        while (next.equipment.some((item) => item.id === `${type}_${n}`)) n++;
        next.equipment.push({ id: `${type}_${n}`, type, name: `${label[0].toUpperCase()}${label.slice(1)} ${n}`, x: 50, y: 50, width: 5, height: 10 });
        if (this._commit(next)) this._render();
      });
    }
    const routing = this._section("Automatic power lines", true);
    this._form(
      routing,
      [{ name: "auto_routes", label: "Automatically connect equipment and markers", selector: { boolean: {} } }],
      { auto_routes: this._config.scene.auto_routes ?? false },
      (data) => ({ ...this._config, scene: { ...this._config.scene, auto_routes: data.auto_routes } })
    );
    this._routePanel = this._section("Energy lines — coordinates and waypoints");
    this._renderRoutePanel();
    const advanced = this._json(
      "Advanced layout",
      this._config.scene,
      (value) => ({ ...this._config, scene: value }),
      "Optional manual editing of primary equipment, label anchors and SVG routes. Use the numeric equipment sections for simple changes. For LLM help, copy the prompt below and attach a screenshot plus your desired positions. Review local image references before sharing. Return/paste only the complete scene JSON; this never edits sensors or device states.",
      "scene"
    );
    this._prompt(advanced, "Layout editing prompt", () => layoutPrompt(this._config));
    this._json(
      "Advanced connections",
      this._config.connections,
      (value) => ({ ...this._config, connections: value }),
      "Only needed for additional measured links between separate equipment entries. Each link needs a unique id, from/to equipment IDs, its own power_entity, optional percentage points, multiplier and threshold in W. Positive power runs from → to; multiplier -1 reverses it. Never infer per-device links by dividing plant totals. Existing native routes are under Advanced layout. Leave [] if no extra links are needed.",
      "connections"
    );
  }
};
if (!customElements.get("customisable-solar-card-editor")) customElements.define("customisable-solar-card-editor", RestoredEditor);

// src/index.js
window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "customisable-solar-card")) {
  window.customCards.push({
    type: "customisable-solar-card",
    name: "Customisable Solar Dash",
    description: "Preserved Sigenergy dashboard, with configurable artwork, equipment and energy routes",
    preview: true,
    documentationURL: "https://github.com/rvodden-lab/Customisable-HA-Solar-Dash"
  });
}
