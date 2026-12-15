// SPDX-License-Identifier: Apache-2.0
import { imageUrl } from "./model.js";

export const DEFAULT_CATALOG_URL = "/local/image/solar-packs/catalog.json";
export function catalogUrl(url = DEFAULT_CATALOG_URL) {
  imageUrl(url);
  if (typeof url !== "string" || !/^\/local\/[^?#\\]+\.json$/.test(url) || url.split("/").includes("..")) {
    throw new Error("Pack catalogue must be a same-origin /local/… .json URL");
  }
  return url;
}
export function normaliseCatalog(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.packs) || input.packs.length > 200) {
    throw new Error("Catalogue must have version: 1 and a packs list (maximum 200)");
  }
  const ids = new Set();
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
export async function loadCatalog(url, fetcher = fetch) {
  const response = await fetcher(catalogUrl(url), {
    credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Catalogue request failed (${response.status}). Create catalog.json using the instructions below.`);
  const length = Number(response.headers?.get("content-length"));
  if (length > 262144) throw new Error("Catalogue exceeds 256 KiB");
  const body = await response.text();
  if (body.length > 262144) throw new Error("Catalogue exceeds 256 KiB");
  return normaliseCatalog(JSON.parse(body));
}
export function applyCatalogPack(config, entry) {
  const [pack] = normaliseCatalog({ version: 1, packs: [entry] });
  const next = JSON.parse(JSON.stringify(config));
  if (pack.kind === "house") {
    next.scene = {
      ...next.scene, image: "", image_night: "", weather_images: {},
      weather_directory: pack.directory, weather_layout: pack.layout, weather_extension: pack.format,
    };
  } else {
    // Explicit car URLs otherwise take precedence over directory-based packs.
    next.car_image = ""; next.car_image_night = "";
    next.vehicle_image_directory = pack.directory;
    next.vehicle_image_layout = pack.layout;
    next.vehicle_image_extension = pack.format;
    next.vehicle_frame = pack.frame;
  }
  return next;
}
