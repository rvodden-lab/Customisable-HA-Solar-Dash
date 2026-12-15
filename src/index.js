// SPDX-License-Identifier: Apache-2.0
import "./restored-card.js";
import "./restored-editor.js";

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "customisable-solar-card")) {
  window.customCards.push({
    type: "customisable-solar-card",
    name: "Customisable Solar Dash",
    description: "Preserved Sigenergy dashboard, with configurable artwork, equipment and energy routes",
    preview: true,
    documentationURL: "https://github.com/rvodden-lab/Customisable-HA-Solar-Dash",
  });
}
